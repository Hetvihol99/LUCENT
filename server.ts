import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT ?? 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// --- Configurable server-side Gemini model policy ---
// Never hardcodes a single model; verifies availability against the API key before use.
const DEFAULT_PRIMARY_MODEL = 'gemini-3.8-flash';
const DEFAULT_FALLBACK_MODELS = ['gemini-3.5-flash-lite'];
const DEPRECATED_MODELS = new Set([
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
]);

const VALID_MODEL_ID_RE = /^gemini-[a-z0-9][a-z0-9.-]{0,60}$/i;

function getConfiguredModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim();
  if (!raw || !VALID_MODEL_ID_RE.test(raw)) return DEFAULT_PRIMARY_MODEL;
  return raw;
}

function getCandidateModels(): string[] {
  const configured = getConfiguredModel();
  const list = [configured, ...DEFAULT_FALLBACK_MODELS];
  const unique: string[] = [];
  for (const m of list) {
    if (!m || DEPRECATED_MODELS.has(m.toLowerCase())) continue;
    if (!unique.includes(m)) unique.push(m);
  }
  return unique;
}

const PLACEHOLDER_API_KEYS = new Set(['MY_GEMINI_API_KEY', 'your-gemini-api-key']);
const REQUEST_TIMEOUT_MS = 26_000;
const PER_MODEL_TIMEOUT_MS = 14_000;
const LIST_MODELS_TIMEOUT_MS = 4_000;

// --- Shared Gemini client (server-side only; never exposed to browser) ---
function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || PLACEHOLDER_API_KEYS.has(apiKey)) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { timeout: PER_MODEL_TIMEOUT_MS },
  });
}

// --- Short-lived live model availability cache (5 minutes) ---
interface AvailabilityCache {
  checkedAt: number;
  availableModels: string[] | null;
  errorCode?: string;
  errorMessage?: string;
}

let modelCache: AvailabilityCache | null = null;
const MODEL_CACHE_TTL_MS = 5 * 60_000;

function normalizeModelId(name: string | undefined): string {
  if (!name) return '';
  return name.replace(/^models\//, '').trim();
}

function classifyGeminiError(
  err: unknown,
  timeoutSeconds = Math.round(REQUEST_TIMEOUT_MS / 1000)
): {
  status: number;
  code: string;
  message: string;
  isModelUnavailable: boolean;
  isRetryableOnFallback: boolean;
} {
  const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = rawMsg.toLowerCase();

  // Extract HTTP status if present on SDK error
  const statusProp =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : undefined;

  if (rawMsg === 'TIMEOUT' || lower.includes('aborted') || lower.includes('timeout')) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: `AI request timed out after ${timeoutSeconds} seconds.`,
      isModelUnavailable: false,
      isRetryableOnFallback: true,
    };
  }

  if (
    statusProp === 401 ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid api key') ||
    lower.includes('unauthenticated')
  ) {
    return {
      status: 401,
      code: 'AUTH_ERROR',
      message: 'Gemini API key authentication failed. Check GEMINI_API_KEY in server secrets.',
      isModelUnavailable: false,
      isRetryableOnFallback: false,
    };
  }

  if (
    statusProp === 403 ||
    lower.includes('permission_denied') ||
    lower.includes('billing') ||
    lower.includes('forbidden')
  ) {
    return {
      status: 403,
      code: 'PERMISSION_DENIED',
      message: 'Access denied or billing required for this Gemini API key.',
      isModelUnavailable: false,
      isRetryableOnFallback: false,
    };
  }

  if (
    statusProp === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      message: 'Gemini API quota has been exceeded. Please retry later.',
      isModelUnavailable: false,
      isRetryableOnFallback: false,
    };
  }

  if (
    statusProp === 404 ||
    lower.includes('not_found') ||
    lower.includes('not found') ||
    lower.includes('model is not supported') ||
    lower.includes('unsupported model') ||
    lower.includes('is not available') ||
    lower.includes('does not exist')
  ) {
    return {
      status: 404,
      code: 'MODEL_UNAVAILABLE',
      message: 'Selected Gemini model is unavailable for this API key.',
      isModelUnavailable: true,
      isRetryableOnFallback: true,
    };
  }

  return {
    status: 502,
    code: 'UPSTREAM_ERROR',
    message: 'AI analysis is currently unavailable.',
    isModelUnavailable: false,
    isRetryableOnFallback: statusProp === 500 || statusProp === 502 || statusProp === 503 || statusProp === 504,
  };
}

/**
 * Verifies which candidate models are actually available to the configured GEMINI_API_KEY.
 * Auth/billing/quota errors are returned directly and NEVER masked.
 */
async function verifyAvailableCandidates(
  ai: GoogleGenAI,
  candidates: string[]
): Promise<{
  verified: string[];
  listSucceeded: boolean;
  fatalError?: { status: number; code: string; message: string };
}> {
  const now = Date.now();
  if (modelCache && now - modelCache.checkedAt < MODEL_CACHE_TTL_MS && modelCache.availableModels) {
    const filtered = candidates.filter((c) => modelCache!.availableModels!.includes(c));
    return {
      verified: filtered,
      listSucceeded: true,
    };
  }

  let timerId: ReturnType<typeof setTimeout> | undefined;
  const timer = new Promise<never>((_, reject) => {
    timerId = setTimeout(() => reject(new Error('TIMEOUT')), LIST_MODELS_TIMEOUT_MS);
    if (typeof timerId.unref === 'function') timerId.unref();
  });

  try {
    const available: string[] = [];
    const listWork = (async () => {
      const pager = await ai.models.list({ config: { pageSize: 100 } });
      for await (const m of pager) {
        const id = normalizeModelId(m.name);
        if (id) available.push(id);
      }
      return available;
    })();
    const resolved = await Promise.race([listWork, timer]);
    modelCache = {
      checkedAt: now,
      availableModels: resolved,
    };
    const filtered = candidates.filter((c) => resolved.includes(c));
    return { verified: filtered, listSucceeded: true };
  } catch (err) {
    const classified = classifyGeminiError(err, Math.round(LIST_MODELS_TIMEOUT_MS / 1000));
    console.error('[lucent-ai] models.list failed:', {
      status: classified.status,
      code: classified.code,
      error: err instanceof Error ? err.message : String(err),
    });
    // Do NOT hide authentication, billing, or quota failures
    if (
      classified.code === 'AUTH_ERROR' ||
      classified.code === 'PERMISSION_DENIED' ||
      classified.code === 'QUOTA_EXCEEDED'
    ) {
      return {
        verified: [],
        listSucceeded: false,
        fatalError: {
          status: classified.status,
          code: classified.code,
          message: classified.message,
        },
      };
    }
    // If listing endpoint itself is slow/restricted on this key, let direct invocation verify per-model
    return { verified: candidates, listSucceeded: false };
  } finally {
    if (timerId !== undefined) clearTimeout(timerId);
  }
}

// --- Lightweight in-memory rate limiter (per IP, 15 req / 60s) ---
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(ip) ?? [];
  const fresh = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (fresh.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, fresh);
    return true;
  }
  fresh.push(now);
  rateBuckets.set(ip, fresh);
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      const kept = v.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (kept.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, kept);
    }
  }
  return false;
}

// --- Strict privacy-preserving payload validator ---
interface ValidatedSnapshot {
  activeDate: string;
  month: string;
  monthTotals: {
    income: number;
    actualExpense: number;
    nonRecurringExpense: number;
    subscriptionExpenseThisMonth: number;
    monthlyEquivalentSubscriptions: number;
  };
  categoryTotals: Array<{ category: string; spent: number; budget: number }>;
  budget: {
    hasBudget: boolean;
    baseBudget: number;
    carryOver: number;
    effectiveBudget: number;
    utilisationPct: number;
  };
  forecast: {
    monthEndSpend: number;
    nonRecurringSpendSoFar: number;
    dayOfMonth: number;
    daysInMonth: number;
    totalSubscriptionsInMonth: number;
  };
  safeToSpend: {
    remaining: number;
    safeToSpendToday: number;
    daysLeftIncludingToday: number;
  };
  subscriptions: Array<{
    name: string;
    amount: number;
    cycle: 'monthly' | 'yearly';
    category: string;
  }>;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e12;
}

function isCleanStr(v: unknown, maxLen = 80): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen;
}

function validateSnapshot(raw: unknown): ValidatedSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;

  if (typeof b.activeDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(b.activeDate)) return null;
  if (typeof b.month !== 'string' || !/^\d{4}-\d{2}$/.test(b.month)) return null;

  const mt = b.monthTotals as Record<string, unknown> | undefined;
  const bg = b.budget as Record<string, unknown> | undefined;
  const fc = b.forecast as Record<string, unknown> | undefined;
  const ss = b.safeToSpend as Record<string, unknown> | undefined;
  if (!mt || !bg || !fc || !ss) return null;

  if (
    !isFiniteNum(mt.income) ||
    !isFiniteNum(mt.actualExpense) ||
    !isFiniteNum(mt.nonRecurringExpense) ||
    !isFiniteNum(mt.subscriptionExpenseThisMonth) ||
    !isFiniteNum(mt.monthlyEquivalentSubscriptions)
  ) {
    return null;
  }

  if (
    typeof bg.hasBudget !== 'boolean' ||
    !isFiniteNum(bg.baseBudget) ||
    !isFiniteNum(bg.carryOver) ||
    !isFiniteNum(bg.effectiveBudget) ||
    !isFiniteNum(bg.utilisationPct)
  ) {
    return null;
  }

  if (
    !isFiniteNum(fc.monthEndSpend) ||
    !isFiniteNum(fc.nonRecurringSpendSoFar) ||
    !isFiniteNum(fc.dayOfMonth) ||
    !isFiniteNum(fc.daysInMonth) ||
    !isFiniteNum(fc.totalSubscriptionsInMonth)
  ) {
    return null;
  }

  if (
    !isFiniteNum(ss.remaining) ||
    !isFiniteNum(ss.safeToSpendToday) ||
    !isFiniteNum(ss.daysLeftIncludingToday)
  ) {
    return null;
  }

  if (!Array.isArray(b.categoryTotals) || b.categoryTotals.length > 30) return null;
  const categoryTotals: ValidatedSnapshot['categoryTotals'] = [];
  for (const item of b.categoryTotals) {
    if (!item || typeof item !== 'object') return null;
    const c = item as Record<string, unknown>;
    if (!isCleanStr(c.category, 60) || !isFiniteNum(c.spent) || !isFiniteNum(c.budget)) {
      return null;
    }
    categoryTotals.push({
      category: c.category.trim(),
      spent: c.spent,
      budget: c.budget,
    });
  }

  if (!Array.isArray(b.subscriptions) || b.subscriptions.length > 100) return null;
  const subscriptions: ValidatedSnapshot['subscriptions'] = [];
  for (const item of b.subscriptions) {
    if (!item || typeof item !== 'object') return null;
    const s = item as Record<string, unknown>;
    if (
      !isCleanStr(s.name, 80) ||
      !isFiniteNum(s.amount) ||
      (s.cycle !== 'monthly' && s.cycle !== 'yearly') ||
      !isCleanStr(s.category, 60)
    ) {
      return null;
    }
    subscriptions.push({
      name: s.name.trim(),
      amount: s.amount,
      cycle: s.cycle,
      category: s.category.trim(),
    });
  }

  // Strictly reconstruct allowlisted fields — private transaction notes never pass through.
  return {
    activeDate: b.activeDate,
    month: b.month,
    monthTotals: {
      income: mt.income,
      actualExpense: mt.actualExpense,
      nonRecurringExpense: mt.nonRecurringExpense,
      subscriptionExpenseThisMonth: mt.subscriptionExpenseThisMonth,
      monthlyEquivalentSubscriptions: mt.monthlyEquivalentSubscriptions,
    },
    categoryTotals,
    budget: {
      hasBudget: bg.hasBudget,
      baseBudget: bg.baseBudget,
      carryOver: bg.carryOver,
      effectiveBudget: bg.effectiveBudget,
      utilisationPct: bg.utilisationPct,
    },
    forecast: {
      monthEndSpend: fc.monthEndSpend,
      nonRecurringSpendSoFar: fc.nonRecurringSpendSoFar,
      dayOfMonth: fc.dayOfMonth,
      daysInMonth: fc.daysInMonth,
      totalSubscriptionsInMonth: fc.totalSubscriptionsInMonth,
    },
    safeToSpend: {
      remaining: ss.remaining,
      safeToSpendToday: ss.safeToSpendToday,
      daysLeftIncludingToday: ss.daysLeftIncludingToday,
    },
    subscriptions,
  };
}

interface StructuredReportOutput {
  spendingAnalysis: string;
  savingsRecommendations: string[];
  subscriptionAnalysis: string;
  budgetSuggestions: Array<{
    category: string;
    currentBudgetInr: number;
    suggestedBudgetInr: number;
    reason: string;
  }>;
  actionableNextSteps: string[];
}

function validateReportResponse(raw: unknown): StructuredReportOutput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.spendingAnalysis !== 'string' || !r.spendingAnalysis.trim()) return null;
  if (typeof r.subscriptionAnalysis !== 'string' || !r.subscriptionAnalysis.trim()) return null;
  if (!Array.isArray(r.savingsRecommendations) || !Array.isArray(r.actionableNextSteps)) return null;
  if (!Array.isArray(r.budgetSuggestions)) return null;

  const savingsRecommendations = r.savingsRecommendations
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 6);
  const actionableNextSteps = r.actionableNextSteps
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .slice(0, 6);

  const budgetSuggestions: StructuredReportOutput['budgetSuggestions'] = [];
  for (const s of r.budgetSuggestions.slice(0, 5)) {
    if (!s || typeof s !== 'object') continue;
    const item = s as Record<string, unknown>;
    if (
      typeof item.category !== 'string' ||
      !isFiniteNum(item.currentBudgetInr) ||
      !isFiniteNum(item.suggestedBudgetInr) ||
      item.suggestedBudgetInr <= 0 ||
      typeof item.reason !== 'string'
    ) {
      continue;
    }
    budgetSuggestions.push({
      category: item.category.trim(),
      currentBudgetInr: Math.round(item.currentBudgetInr),
      suggestedBudgetInr: Math.round(item.suggestedBudgetInr),
      reason: item.reason.trim(),
    });
  }

  return {
    spendingAnalysis: r.spendingAnalysis.trim(),
    savingsRecommendations,
    subscriptionAnalysis: r.subscriptionAnalysis.trim(),
    budgetSuggestions,
    actionableNextSteps,
  };
}

interface StructuredChatOutput {
  answer: string;
  factsCited: string[];
  suggestions: string[];
  followUpPrompts: string[];
}

function validateChatResponse(raw: unknown): StructuredChatOutput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.answer !== 'string' || !r.answer.trim()) return null;

  const factsCited = Array.isArray(r.factsCited)
    ? r.factsCited.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 5)
    : [];
  const suggestions = Array.isArray(r.suggestions)
    ? r.suggestions.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 4)
    : [];
  const followUpPrompts = Array.isArray(r.followUpPrompts)
    ? r.followUpPrompts.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 3)
    : [];

  return {
    answer: r.answer.trim(),
    factsCited,
    suggestions,
    followUpPrompts,
  };
}

async function runInteractionWithModelFallback(params: {
  ai: GoogleGenAI;
  candidates: string[];
  systemInstruction: string;
  input: string;
  schema: Record<string, unknown>;
  timeoutMs: number;
}): Promise<{
  ok: true;
  rawText: string;
  modelUsed: string;
  modelFallbackNote?: string;
} | {
  ok: false;
  status: number;
  code: string;
  message: string;
}> {
  const { ai, candidates, systemInstruction, input, schema, timeoutMs } = params;
  const configuredPrimary = candidates[0] ?? DEFAULT_PRIMARY_MODEL;

  // Call candidate models directly without an extra blocking models.list() round trip
  // (critical on Vercel serverless cold starts). Auth/billing/quota errors return immediately;
  // model-unavailable, timeout, or transient 5xx overload falls through to the faster fallback model.
  const orderedToTry = candidates;
  if (orderedToTry.length === 0) {
    return {
      ok: false,
      status: 404,
      code: 'MODEL_UNAVAILABLE',
      message: 'No Gemini models are configured. Set GEMINI_MODEL to a supported model.',
    };
  }

  const deadline = Date.now() + timeoutMs;
  const totalSeconds = Math.round(timeoutMs / 1000);
  let lastError: { status: number; code: string; message: string } | null = null;

  for (let i = 0; i < orderedToTry.length; i++) {
    const modelId = orderedToTry[i];
    const remainingTotalMs = deadline - Date.now();
    if (remainingTotalMs <= 500) {
      return {
        ok: false,
        status: 504,
        code: 'TIMEOUT',
        message: `AI request timed out after ${totalSeconds} seconds.`,
      };
    }

    const attemptTimeoutMs =
      i < orderedToTry.length - 1
        ? Math.min(PER_MODEL_TIMEOUT_MS, remainingTotalMs)
        : remainingTotalMs;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);

    try {
      const interactionPromise = ai.interactions.create({
        model: modelId,
        system_instruction: systemInstruction,
        input,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        controller.signal.addEventListener('abort', () => {
          reject(new Error('TIMEOUT'));
        });
      });

      const interaction = await Promise.race([interactionPromise, timeoutPromise]);
      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        return {
          ok: false,
          status: 502,
          code: 'INVALID_RESPONSE',
          message: 'Empty response received from Gemini.',
        };
      }

      const usedFallback = modelId !== configuredPrimary;
      return {
        ok: true,
        rawText,
        modelUsed: modelId,
        modelFallbackNote: usedFallback
          ? `Configured model "${configuredPrimary}" was unavailable; responded using "${modelId}".`
          : undefined,
      };
    } catch (err) {
      const classified = classifyGeminiError(err, totalSeconds);
      console.error('[lucent-ai] interaction failed:', {
        modelId,
        status: classified.status,
        code: classified.code,
        error: err instanceof Error ? err.message : String(err),
      });
      lastError = {
        status: classified.status,
        code: classified.code,
        message: classified.message,
      };

      // Fall back to next candidate model ONLY for model-unavailable, timeout, or transient 5xx overload.
      // Never mask quota, auth, billing, or permission errors by switching models.
      if (!classified.isRetryableOnFallback) {
        return { ok: false, ...lastError };
      }

      if (classified.isModelUnavailable) {
        modelCache = null;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    status: lastError?.status ?? 404,
    code: lastError?.code ?? 'MODEL_UNAVAILABLE',
    message: lastError?.message ?? 'No configured Gemini model is currently available.',
  };
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Safe non-secret status endpoint for Lucent AI header & availability check
  app.get('/api/lucent-ai/status', async (_req: Request, res: Response) => {
    try {
      const ai = createGeminiClient();
      const candidates = getCandidateModels();
      const configuredModel = getConfiguredModel();

      if (!ai) {
        res.json({
          configured: false,
          configuredModel,
          fallbackCandidates: candidates.slice(1),
          verifiedAvailableModels: [],
        });
        return;
      }

      const avail = await verifyAvailableCandidates(ai, candidates);
      res.json({
        configured: true,
        configuredModel,
        fallbackCandidates: candidates.slice(1),
        verifiedAvailableModels: avail.listSucceeded ? avail.verified : [],
        availabilityVerified: avail.listSucceeded,
        statusError: avail.fatalError?.message,
      });
    } catch (err) {
      console.error('[lucent-ai] status check failed:', err);
      res.status(500).json({
        configured: false,
        configuredModel: getConfiguredModel(),
        fallbackCandidates: getCandidateModels().slice(1),
        verifiedAvailableModels: [],
        availabilityVerified: false,
        statusError: 'Unable to check Gemini API status.',
      });
    }
  });

  app.use('/api/lucent-ai', express.json({ limit: '32kb' }));

  app.post('/api/lucent-ai', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Rate limit reached. Please wait a minute before running another analysis.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const bodyObj = req.body as Record<string, unknown> | undefined;
    const isEnvelope =
      bodyObj &&
      typeof bodyObj === 'object' &&
      ('mode' in bodyObj || 'snapshot' in bodyObj);

    const mode: 'report' | 'chat' =
      isEnvelope && bodyObj.mode === 'chat' ? 'chat' : 'report';

    const snapshot = validateSnapshot(isEnvelope ? bodyObj.snapshot : req.body);
    if (!snapshot) {
      res.status(400).json({
        error: 'Invalid financial snapshot payload.',
        code: 'INVALID_PAYLOAD',
      });
      return;
    }

    let question = '';
    if (mode === 'chat') {
      if (typeof bodyObj?.question !== 'string' || !bodyObj.question.trim()) {
        res.status(400).json({
          error: 'Please enter a question to ask Lucent AI.',
          code: 'INVALID_QUESTION',
        });
        return;
      }
      question = bodyObj.question.trim().slice(0, 400);
    }

    const ai = createGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in server secrets.',
        code: 'KEY_MISSING',
      });
      return;
    }

    const candidates = getCandidateModels();

    if (mode === 'chat') {
      const chatSchema = {
        type: 'object',
        properties: {
          answer: {
            type: 'string',
            description: 'Direct, clear 2-4 sentence answer grounded strictly in the provided INR snapshot.',
          },
          factsCited: {
            type: 'array',
            items: { type: 'string' },
            description: 'Exact calculated numbers cited from the snapshot (e.g. "Food & Dining spend: ₹6,010").',
          },
          suggestions: {
            type: 'array',
            items: { type: 'string' },
            description: '1-3 practical, non-investment suggestions explaining the reasoning.',
          },
          followUpPrompts: {
            type: 'array',
            items: { type: 'string' },
            description: '2-3 short follow-up questions the user could ask next.',
          },
        },
        required: ['answer', 'factsCited', 'suggestions', 'followUpPrompts'],
      };

      const result = await runInteractionWithModelFallback({
        ai,
        candidates,
        systemInstruction:
          'You are Lucent AI, a calm and precise personal finance assistant for INR (Indian Rupees) budgets. Answer ONLY using the real aggregated numbers in the provided snapshot. Never fabricate transactions, notes, or figures. Clearly separate calculated facts (factsCited) from your recommendations (suggestions). Never provide investment advice. Return strictly valid JSON.',
        input: `User question: ${question}\n\nAggregated INR financial snapshot (no private notes):\n${JSON.stringify(snapshot)}`,
        schema: chatSchema,
        timeoutMs: REQUEST_TIMEOUT_MS,
      });

      if (!result.ok) {
        res.status(result.status).json({ error: result.message, code: result.code });
        return;
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(result.rawText);
      } catch {
        res.status(502).json({
          error: 'AI response could not be parsed as valid JSON.',
          code: 'INVALID_RESPONSE',
        });
        return;
      }

      const structured = validateChatResponse(parsedJson);
      if (!structured) {
        res.status(502).json({
          error: 'AI chat response did not match the expected structure.',
          code: 'INVALID_RESPONSE',
        });
        return;
      }

      res.json({
        ...structured,
        source: 'ai',
        modelUsed: result.modelUsed,
        modelFallbackNote: result.modelFallbackNote,
      });
      return;
    }

    // Structured 5-section report mode
    const reportSchema = {
      type: 'object',
      properties: {
        spendingAnalysis: {
          type: 'string',
          description: 'Concise 2-3 sentence overview of spending pace vs budget and forecast.',
        },
        savingsRecommendations: {
          type: 'array',
          items: { type: 'string' },
          description: '2-4 concrete savings recommendations grounded in snapshot numbers.',
        },
        subscriptionAnalysis: {
          type: 'string',
          description: 'Concise evaluation of recurring commitments relative to income.',
        },
        budgetSuggestions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              category: { type: 'string' },
              currentBudgetInr: { type: 'number' },
              suggestedBudgetInr: { type: 'number' },
              reason: { type: 'string' },
            },
            required: ['category', 'currentBudgetInr', 'suggestedBudgetInr', 'reason'],
          },
          description: 'Optional category budget adjustments based on actual spending.',
        },
        actionableNextSteps: {
          type: 'array',
          items: { type: 'string' },
          description: '2-4 immediate, practical budgeting next steps.',
        },
      },
      required: [
        'spendingAnalysis',
        'savingsRecommendations',
        'subscriptionAnalysis',
        'budgetSuggestions',
        'actionableNextSteps',
      ],
    };

    const result = await runInteractionWithModelFallback({
      ai,
      candidates,
      systemInstruction:
        'You are a careful, concise personal budgeting analyst for INR (Indian Rupees) finances. Use exact figures from the provided snapshot only. Never invent numbers, never give investment/stock/crypto advice, and keep recommendations grounded in budgeting, cashflow, and subscriptions. Return strictly valid JSON matching the requested schema.',
      input: `Analyze this personal INR finance snapshot strictly using only the provided numbers. Never invent figures. Never give investment advice.\n\nSnapshot JSON:\n${JSON.stringify(snapshot)}`,
      schema: reportSchema,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.message, code: result.code });
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(result.rawText);
    } catch {
      res.status(502).json({
        error: 'AI response could not be parsed as valid JSON.',
        code: 'INVALID_RESPONSE',
      });
      return;
    }

    const structured = validateReportResponse(parsedJson);
    if (!structured) {
      res.status(502).json({
        error: 'AI response did not match the expected structure.',
        code: 'INVALID_RESPONSE',
      });
      return;
    }

    res.json({
      ...structured,
      source: 'ai',
      modelUsed: result.modelUsed,
      modelFallbackNote: result.modelFallbackNote,
    });
  });

  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err) {
      const e = err as { type?: string };
      if (e.type === 'entity.too.large') {
        res.status(413).json({ error: 'Request payload is too large.', code: 'PAYLOAD_TOO_LARGE' });
        return;
      }
      if (e.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Malformed JSON body.', code: 'INVALID_JSON' });
        return;
      }
    }
    next(err);
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

// Build the Express application once. Vercel imports this app from api/[...path].ts;
// local development still starts the HTTP listener as before.
const app = await createApp();
export default app;

if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lucent server listening on http://0.0.0.0:${PORT}`);
  });
}
