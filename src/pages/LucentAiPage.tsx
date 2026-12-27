import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GlassCard } from '../components/GlassCard';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { AiOrbLoader, ButtonSpinner } from '../components/Loaders';
import { useFinance } from '../store/FinanceContext';
import {
  buildLucentAiPayload,
  buildRuleBasedFallback,
  hashPayload,
} from '../lib/calculations';
import { buildChatRuleBasedFallback } from '../lib/aiFallback';
import { rupeesToPaise } from '../lib/currency';
import { getLocalTimestampLabel } from '../lib/dates';
import type { LucentAiChatMessage, LucentAiResponse, LucentAiStatus } from '../types/finance';

const SUGGESTED_PROMPTS = [
  'Where did I spend the most money?',
  'How can I save ₹2,000 this month?',
  'Which subscriptions cost me the most?',
  'Am I exceeding my budget?',
  'What should I improve next month?',
];

function ProgressiveText({ text, animate }: { text: string; animate: boolean }) {
  const [shown, setShown] = useState(() => {
    if (!animate) return text.length;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return text.length;
    }
    return Math.min(18, text.length);
  });

  useEffect(() => {
    if (!animate) {
      setShown(text.length);
      return;
    }
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setShown(text.length);
      return;
    }

    setShown(Math.min(18, text.length));
    const step = Math.max(4, Math.ceil(text.length / 28));
    const id = window.setInterval(() => {
      setShown((curr) => {
        if (curr >= text.length) {
          window.clearInterval(id);
          return text.length;
        }
        return Math.min(text.length, curr + step);
      });
    }, 18);

    return () => window.clearInterval(id);
  }, [animate, text]);

  return <>{text.slice(0, shown)}</>;
}

export function LucentAiPage() {
  const {
    data,
    activeToday,
    activeMonth,
    aiResult,
    setAiResult,
    aiMessages,
    addAiMessage,
    clearAiMessages,
    updateCategoryBudget,
    pushToast,
  } = useFinance();

  const [viewMode, setViewMode] = useState<'chat' | 'report'>('chat');
  const [questionInput, setQuestionInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [status, setStatus] = useState<LucentAiStatus | null>(null);
  const [latestAnimatedMsgId, setLatestAnimatedMsgId] = useState<string | null>(null);
  const [pendingSuggestion, setPendingSuggestion] = useState<
    LucentAiResponse['budgetSuggestions'][number] | null
  >(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  const payload = useMemo(
    () =>
      buildLucentAiPayload(
        data.transactions,
        data.subscriptions,
        data.budgets,
        activeToday,
        data.settings.carryOver
      ),
    [data.transactions, data.subscriptions, data.budgets, activeToday, data.settings.carryOver]
  );

  const currentHash = useMemo(() => hashPayload(payload), [payload]);
  const isStale = Boolean(aiResult && aiResult.dataHash && aiResult.dataHash !== currentHash);

  // Check safe non-secret server configuration & model availability
  useEffect(() => {
    let active = true;
    fetch('/api/lucent-ai/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: LucentAiStatus | null) => {
        if (active && json) setStatus(json);
      })
      .catch(() => {
        // Offline or unreachable — fallback handles gracefully
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [aiMessages.length, chatLoading]);

  const askQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || chatLoading) return;
    setQuestionInput('');
    setLastFailedQuestion(null);

    const userMsg: LucentAiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      timestamp: getLocalTimestampLabel(),
    };
    addAiMessage(userMsg);
    setChatLoading(true);

    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 22_000);
      const res = await fetch('/api/lucent-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          question: q,
          snapshot: payload,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timer);

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({} as { error?: string; code?: string }));
        const reason = errBody.error || `AI service unavailable (HTTP ${res.status}).`;
        setLastFailedQuestion(q);
        addAiMessage({
          ...buildChatRuleBasedFallback(q, payload, reason),
          errorCode: errBody.code,
        });
        return;
      }

      const body = (await res.json()) as {
        answer?: string;
        factsCited?: string[];
        suggestions?: string[];
        followUpPrompts?: string[];
        modelUsed?: string;
        modelFallbackNote?: string;
      };

      if (!body.answer) {
        setLastFailedQuestion(q);
        addAiMessage(
          buildChatRuleBasedFallback(q, payload, 'Received an unexpected AI response format.')
        );
        return;
      }

      const newId = `a-${Date.now()}`;
      setLatestAnimatedMsgId(newId);
      addAiMessage({
        id: newId,
        role: 'assistant',
        content: body.answer,
        factsCited: Array.isArray(body.factsCited) ? body.factsCited : [],
        suggestions: Array.isArray(body.suggestions) ? body.suggestions : [],
        followUpPrompts: Array.isArray(body.followUpPrompts) ? body.followUpPrompts : [],
        source: 'ai',
        modelUsed: body.modelUsed,
        modelFallbackNote: body.modelFallbackNote,
        timestamp: getLocalTimestampLabel(),
      });
    } catch {
      const reason = navigator.onLine
        ? 'Request timed out or server was unreachable.'
        : 'Device appears offline.';
      setLastFailedQuestion(q);
      const fallback = buildChatRuleBasedFallback(q, payload, reason);
      setLatestAnimatedMsgId(fallback.id);
      addAiMessage(fallback);
    } finally {
      setChatLoading(false);
    }
  };

  const handleAnalyzeReport = async () => {
    setReportLoading(true);
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 22_000);
      const res = await fetch('/api/lucent-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'report',
          snapshot: payload,
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timeout);

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({} as { error?: string }));
        const reason = errBody.error || `AI unavailable (HTTP ${res.status}).`;
        setAiResult(buildRuleBasedFallback(payload, reason, currentHash));
        return;
      }

      const body = (await res.json()) as Partial<LucentAiResponse>;
      if (!body.spendingAnalysis || !body.subscriptionAnalysis || !Array.isArray(body.savingsRecommendations)) {
        setAiResult(
          buildRuleBasedFallback(payload, 'Received an unexpected AI response format.', currentHash)
        );
        return;
      }

      setAiResult({
        spendingAnalysis: body.spendingAnalysis,
        savingsRecommendations: body.savingsRecommendations,
        subscriptionAnalysis: body.subscriptionAnalysis,
        budgetSuggestions: Array.isArray(body.budgetSuggestions) ? body.budgetSuggestions : [],
        actionableNextSteps: Array.isArray(body.actionableNextSteps) ? body.actionableNextSteps : [],
        source: 'ai',
        modelUsed: body.modelUsed,
        modelFallbackNote: body.modelFallbackNote,
        generatedAt: getLocalTimestampLabel(),
        dataHash: currentHash,
      });
    } catch {
      const reason = navigator.onLine
        ? 'AI unavailable or timed out. Showing local rule-based analysis.'
        : 'Device appears offline. Showing local rule-based analysis.';
      setAiResult(buildRuleBasedFallback(payload, reason, currentHash));
    } finally {
      setReportLoading(false);
    }
  };

  const fmtInr = (n: number) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(n);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
            Lucent AI
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {status?.configured
              ? `Server model: ${status.configuredModel}${
                  status.availabilityVerified && status.verifiedAvailableModels.length > 0
                    ? ` · Verified: ${status.verifiedAvailableModels.join(', ')}`
                    : ''
                }`
              : 'Optional Gemini assistant — runs with local rule-based fallback when unconfigured or offline'}
          </p>
        </div>

        {/* Mode switch */}
        <div className="flex items-center gap-1 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-1">
          <button
            type="button"
            onClick={() => setViewMode('chat')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              viewMode === 'chat'
                ? 'bg-[var(--accent-primary)] text-[var(--bg-canvas)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>Assistant</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('report')}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
              viewMode === 'report'
                ? 'bg-[var(--accent-primary)] text-[var(--bg-canvas)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>5-Section Report</span>
          </button>
        </div>
      </div>

      {/* Privacy disclosure */}
      <GlassCard variant="secondary" className="p-4 flex items-start gap-3">
        <Lock className="h-4 w-4 shrink-0 text-[var(--silver)] mt-0.5" aria-hidden="true" />
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">Privacy:</strong> Sends only aggregated month totals, category totals, budgets, forecast, safe-to-spend, and subscription names/amounts/cycles for <strong>{activeMonth}</strong>. Private transaction notes are never transmitted.
          {status?.statusError ? (
            <span className="block mt-1 text-[var(--warning)]">{status.statusError}</span>
          ) : null}
        </p>
      </GlassCard>

      {viewMode === 'chat' ? (
        <div className="space-y-4">
          {/* Prompt chips */}
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={chatLoading}
                onClick={() => askQuestion(prompt)}
                className="min-h-[38px] rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--glass-border-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Conversation area */}
          <GlassCard className="p-4 sm:p-6 space-y-4 min-h-[340px] flex flex-col justify-between">
            <div className="space-y-4 max-h-[54vh] overflow-y-auto pr-1">
              {aiMessages.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Sparkles className="mx-auto h-7 w-7 text-[var(--silver)]" />
                  <p className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    Ask anything about {activeMonth}
                  </p>
                  <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
                    Choose a suggested prompt above or type your own question. Lucent separates calculated facts from recommendations and never fabricates transactions.
                  </p>
                </div>
              ) : (
                aiMessages.map((msg) =>
                  msg.role === 'user' ? (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="flex justify-end"
                    >
                      <div className="max-w-[85%] rounded-2xl rounded-br-md border border-[var(--glass-border)] bg-black/[0.04] dark:bg-white/[0.09] px-4 py-2.5 text-sm text-[var(--text-primary)]">
                        {msg.content}
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 12, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                      className="space-y-2.5 max-w-[92%]"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                            msg.source === 'ai'
                              ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                              : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                          }`}
                        >
                          {msg.source === 'ai' ? <Sparkles className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}
                          <span>
                            {msg.source === 'ai'
                              ? `AI-generated${msg.modelUsed ? ` · ${msg.modelUsed}` : ''}`
                              : 'Rule-based fallback'}
                          </span>
                        </span>
                        <span className="text-[var(--text-muted)]">{msg.timestamp}</span>
                      </div>

                      <div className="rounded-2xl rounded-bl-md border border-[var(--divider)] bg-[#F8FAFC] dark:bg-[#131820] p-4 space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
                        <p>
                          <ProgressiveText
                            text={msg.content}
                            animate={msg.id === latestAnimatedMsgId}
                          />
                        </p>

                        {msg.modelFallbackNote && (
                          <p className="text-[11px] text-[var(--warning)]">{msg.modelFallbackNote}</p>
                        )}
                        {msg.source === 'fallback' && msg.fallbackReason && (
                          <p className="text-[11px] text-[var(--warning)]">
                            AI unavailable: {msg.fallbackReason}
                          </p>
                        )}

                        {msg.factsCited && msg.factsCited.length > 0 && (
                          <div className="border-t border-[var(--divider)] pt-2.5 space-y-1">
                            <p className="text-[11px] font-semibold text-[var(--silver)]">
                              Calculated facts cited
                            </p>
                            <ul className="space-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
                              {msg.factsCited.map((f, idx) => (
                                <li key={idx}>• {f}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.suggestions && msg.suggestions.length > 0 && (
                          <div className="border-t border-[var(--divider)] pt-2.5 space-y-1">
                            <p className="text-[11px] font-semibold text-[var(--accent-emerald)]">
                              Suggestions
                            </p>
                            <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
                              {msg.suggestions.map((s, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-emerald)] mt-0.5" />
                                  <span>{s}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {msg.followUpPrompts && msg.followUpPrompts.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.followUpPrompts.map((fp, idx) => (
                              <button
                                key={idx}
                                type="button"
                                disabled={chatLoading}
                                onClick={() => askQuestion(fp)}
                                className="glass-btn rounded-xl px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                {fp}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )
                )
              )}

              {chatLoading && <AiOrbLoader label="Analyzing your numbers" />}

              <div ref={chatEndRef} />
            </div>

            {lastFailedQuestion && !chatLoading && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-3.5 py-2 text-xs text-[var(--warning)]">
                <span>Live AI call did not succeed for the last question.</span>
                <button
                  type="button"
                  onClick={() => askQuestion(lastFailedQuestion)}
                  className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 shrink-0"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            {/* Input bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion(questionInput);
              }}
              className="flex items-center gap-2 border-t border-[var(--divider)] pt-4"
            >
              <input
                type="text"
                aria-label="Ask Lucent AI a question"
                placeholder="Ask about your spending, budget, or savings…"
                maxLength={400}
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                className="lucent-input min-h-[46px] flex-1 rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
              {aiMessages.length > 0 && (
                <button
                  type="button"
                  onClick={clearAiMessages}
                  aria-label="Clear conversation"
                  title="Clear conversation"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-[var(--glass-border)] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={chatLoading || !questionInput.trim()}
                aria-label="Send message"
                className="btn-sheen flex h-[46px] min-w-[46px] sm:min-w-[82px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 text-xs font-semibold text-[var(--bg-canvas)] transition-transform active:scale-95 disabled:opacity-45"
              >
                {chatLoading ? <ButtonSpinner /> : <Send className="h-4 w-4" />}
                <span className="hidden sm:inline">{chatLoading ? 'Wait' : 'Ask'}</span>
              </button>
            </form>
          </GlassCard>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--text-muted)]">
              Structured snapshot review across spending, savings, subscriptions, budgets, and next steps.
            </p>
            <button
              type="button"
              disabled={reportLoading}
              onClick={handleAnalyzeReport}
              className="btn-sheen inline-flex min-h-[44px] min-w-[164px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 text-xs font-semibold text-[var(--bg-canvas)] transition-transform active:scale-95 disabled:opacity-50"
            >
              {reportLoading ? <ButtonSpinner /> : <Sparkles className="h-4 w-4" />}
              <span>{reportLoading ? 'Analyzing…' : aiResult ? 'Re-analyze Report' : 'Generate Report'}</span>
            </button>
          </div>

          {aiResult && !reportLoading && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold ${
                    aiResult.source === 'ai'
                      ? 'bg-[var(--accent-emerald-soft)] text-[var(--accent-emerald)]'
                      : 'bg-[var(--warning-soft)] text-[var(--warning)]'
                  }`}
                >
                  {aiResult.source === 'ai' ? <Sparkles className="h-3.5 w-3.5" /> : <AlertCircle className="h-3.5 w-3.5" />}
                  <span>
                    {aiResult.source === 'ai'
                      ? `AI-generated${aiResult.modelUsed ? ` · ${aiResult.modelUsed}` : ''}`
                      : 'Rule-based fallback'}
                  </span>
                </span>
                <span className="text-[var(--text-muted)]">Generated {aiResult.generatedAt}</span>
              </div>

              {isStale && (
                <span className="font-medium text-[var(--warning)]">
                  Data changed since this report — re-analyze to refresh.
                </span>
              )}
            </div>
          )}

          {aiResult?.modelFallbackNote && !reportLoading && (
            <GlassCard variant="secondary" className="p-3.5 text-xs text-[var(--warning)]">
              {aiResult.modelFallbackNote}
            </GlassCard>
          )}

          {aiResult?.source === 'fallback' && aiResult.fallbackReason && !reportLoading && (
            <GlassCard variant="secondary" className="p-3.5 border-[var(--warning)]/35 bg-[var(--warning-soft)] text-xs text-[var(--text-primary)]">
              <strong>AI unavailable:</strong> {aiResult.fallbackReason} Showing local rule-based results from your real figures.
            </GlassCard>
          )}

          {reportLoading && (
            <div className="space-y-4">
              <AiOrbLoader label="Building your 5-section report" />
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <GlassCard key={n} variant="secondary" className={`p-5 space-y-3 ${n === 5 ? 'md:col-span-2' : ''}`}>
                    <div className="glass-shimmer h-4 w-36 rounded" />
                    <div className="glass-shimmer h-3 w-full rounded" />
                    <div className="glass-shimmer h-3 w-5/6 rounded" />
                  </GlassCard>
                ))}
              </div>
            </div>
          )}

          {!reportLoading && aiResult && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <GlassCard variant="secondary" className="p-5 space-y-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  1. Spending analysis
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {aiResult.spendingAnalysis}
                </p>
              </GlassCard>

              <GlassCard variant="secondary" className="p-5 space-y-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  2. Savings recommendations
                </h2>
                <ul className="space-y-2 text-sm text-[var(--text-secondary)]">
                  {aiResult.savingsRecommendations.map((rec, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent-emerald)] mt-0.5" />
                      <span>{rec}</span>
                    </li>
                  ))}
                </ul>
              </GlassCard>

              <GlassCard variant="secondary" className="p-5 space-y-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  3. Subscription analysis
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                  {aiResult.subscriptionAnalysis}
                </p>
              </GlassCard>

              <GlassCard variant="secondary" className="p-5 space-y-3">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  4. Budget suggestions
                </h2>
                {aiResult.budgetSuggestions.length === 0 ? (
                  <p className="text-sm text-[var(--text-muted)]">No category budget adjustments needed right now.</p>
                ) : (
                  <div className="space-y-2.5">
                    {aiResult.budgetSuggestions.map((s, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">{s.category}</span>
                          <span className="text-xs font-semibold tabular-nums text-[var(--silver-bright)]">
                            {fmtInr(s.currentBudgetInr)} → {fmtInr(s.suggestedBudgetInr)}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">{s.reason}</p>
                        <button
                          type="button"
                          onClick={() => setPendingSuggestion(s)}
                          className="min-h-[36px] rounded-lg border border-[var(--glass-border)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--glass-border-hover)]"
                        >
                          Review & Apply
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </GlassCard>

              <GlassCard variant="secondary" className="p-5 space-y-2 md:col-span-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  5. Actionable next steps
                </h2>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-[var(--text-secondary)]">
                  {aiResult.actionableNextSteps.map((step, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 rounded-xl border border-[var(--divider)] bg-black/[0.02] dark:bg-white/[0.02] p-3"
                    >
                      <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--silver)] mt-0.5" />
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            </div>
          )}

          {!reportLoading && !aiResult && (
            <GlassCard className="p-10 text-center space-y-3">
              <Sparkles className="mx-auto h-7 w-7 text-[var(--silver)]" />
              <p className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Generate your 5-section financial report
              </p>
              <p className="mx-auto max-w-md text-xs text-[var(--text-muted)]">
                Covers spending analysis, savings recommendations, subscription burden, budget suggestions, and next steps — automatically falling back locally if Gemini is unavailable.
              </p>
            </GlassCard>
          )}
        </div>
      )}

      <ConfirmDialog
        open={pendingSuggestion !== null}
        onClose={() => setPendingSuggestion(null)}
        title={`Update ${pendingSuggestion?.category ?? ''} budget?`}
        description={
          pendingSuggestion
            ? `Change the ${activeMonth} budget for ${pendingSuggestion.category} from ${fmtInr(pendingSuggestion.currentBudgetInr)} to ${fmtInr(pendingSuggestion.suggestedBudgetInr)}? (${pendingSuggestion.reason})`
            : ''
        }
        confirmLabel="Apply budget change"
        confirmVariant="primary"
        onConfirm={() => {
          if (pendingSuggestion) {
            updateCategoryBudget(
              activeMonth,
              pendingSuggestion.category,
              rupeesToPaise(pendingSuggestion.suggestedBudgetInr)
            );
            pushToast({
              message: `Updated ${pendingSuggestion.category} budget for ${activeMonth}.`,
              variant: 'success',
            });
          }
        }}
      />
    </div>
  );
}
