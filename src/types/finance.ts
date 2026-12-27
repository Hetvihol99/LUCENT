export type TransactionType = 'income' | 'expense';

export type SubscriptionCycle = 'monthly' | 'yearly';

export type ThemeMode = 'dark' | 'light' | 'system';

export type PageId =
  | 'home'
  | 'activity'
  | 'subscriptions'
  | 'budgets'
  | 'insights'
  | 'ai'
  | 'settings';

export type OccurrenceStatus = 'charged' | 'due_today' | 'upcoming';

export interface Transaction {
  id: string;
  type: TransactionType;
  /** Integer paise (1 INR = 100 paise) */
  amount: number;
  category: string;
  /** Local calendar date YYYY-MM-DD */
  date: string;
  note: string;
  /** Local ISO-like creation timestamp string or epoch ms */
  createdAt: number;
}

export interface PriceHistoryEntry {
  /** Effective date YYYY-MM-DD from which this price applies to renewals */
  from: string;
  /** Integer paise */
  amount: number;
}

export interface PausePeriod {
  /** Inclusive start YYYY-MM-DD */
  start: string;
  /** Inclusive end YYYY-MM-DD, or null if currently paused indefinitely */
  end: string | null;
}

export interface Subscription {
  id: string;
  name: string;
  priceHistory: PriceHistoryEntry[];
  cycle: SubscriptionCycle;
  category: string;
  /** Anchor billing start date YYYY-MM-DD */
  startDate: string;
  pauses: PausePeriod[];
  /** Inclusive last active billing date YYYY-MM-DD, or null if active */
  endDate: string | null;
}

export interface BudgetMonth {
  /** YYYY-MM */
  month: string;
  /** Integer paise */
  overall: number;
  /** Category name -> integer paise */
  categories: Record<string, number>;
}

export interface AppSettings {
  currency: 'INR';
  theme: ThemeMode;
  /** Local YYYY-MM-DD when time-lens simulation is active, else null */
  simulatedDate: string | null;
  /** Default on */
  carryOver: boolean;
  dismissedAlerts: string[];
}

export interface PersistedDataV1 {
  version: 1;
  initialized: boolean;
  transactions: Transaction[];
  subscriptions: Subscription[];
  budgets: BudgetMonth[];
  settings: AppSettings;
}

export interface SubscriptionOccurrence {
  key: string;
  subscriptionId: string;
  subscriptionName: string;
  category: string;
  /** Renewal date YYYY-MM-DD */
  date: string;
  /** Integer paise */
  amount: number;
  cycle: SubscriptionCycle;
  status: OccurrenceStatus;
}

export interface ActivityEntry {
  id: string;
  source: 'transaction' | 'subscription';
  type: TransactionType;
  amount: number;
  category: string;
  date: string;
  note: string;
  createdAt: number;
  isScheduled: boolean;
  subscriptionId?: string;
  occurrenceStatus?: OccurrenceStatus;
  transaction?: Transaction;
}

export interface BudgetEvaluation {
  month: string;
  hasBudget: boolean;
  isInherited: boolean;
  inheritedFromMonth: string | null;
  /** Base overall budget in integer paise */
  baseBudget: number;
  /** Carry-over from previous month in integer paise (can be negative) */
  carryOver: number;
  /** baseBudget + carryOver (when carryOver enabled) */
  effectiveBudget: number;
  previousMonth: string | null;
  previousEffectiveBudget: number;
  previousSpent: number;
  /** Actual expenses through today (or full month for past months) */
  spentToDate: number;
  /** Category base budgets (inherited if month has none) */
  categoryBudgets: Record<string, number>;
  /** Actual category spending through today */
  categorySpent: Record<string, number>;
  /** Utilisation ratio 0..infinity (0 when budget <= 0) */
  overallUtilisation: number;
  overallAlert: 'ok' | 'warning' | 'exceeded' | 'none';
  categoryAlerts: Array<{
    category: string;
    budget: number;
    spent: number;
    utilisation: number;
    status: 'warning' | 'exceeded';
  }>;
}

export interface SafeToSpendResult {
  hasBudget: boolean;
  effectiveBudget: number;
  baseBudget: number;
  carryOver: number;
  spentToDate: number;
  futureSubscriptionChargesThisMonth: number;
  scheduledExpensesThisMonth: number;
  remaining: number;
  daysLeftIncludingToday: number;
  /** Integer paise (rounded to nearest paisa), >= 0 */
  safeToSpendToday: number;
  overspendAmount: number;
  isPastMonth: boolean;
  isFutureMonth: boolean;
}

export interface ForecastResult {
  month: string;
  isPastMonth: boolean;
  isFutureMonth: boolean;
  /** For past months, actual spending */
  actualTotalSpend: number;
  nonRecurringSpendSoFar: number;
  dayOfMonth: number;
  daysInMonth: number;
  projectedNonRecurring: number;
  /** All applicable subscription occurrences in that month (charged + due today + upcoming) */
  totalSubscriptionsInMonth: number;
  /** Official formula result in integer paise */
  monthEndSpend: number;
}

export interface HealthScoreResult {
  hasEnoughData: boolean;
  reason?: string;
  totalScore: number;
  savingsRate: {
    score: number;
    max: 35;
    ratePct: number;
    income: number;
    expenses: number;
    detail: string;
  };
  budgetAdherence: {
    score: number;
    max: 35;
    detail: string;
    utilisationPct: number;
    effectiveBudget: number;
    spent: number;
  };
  subscriptionBurden: {
    score: number;
    max: 15;
    ratioPct: number;
    monthlySubEquivalent: number;
    income: number;
    detail: string;
  };
  spendingConsistency: {
    score: number;
    max: 15;
    cv: number;
    monthlySamples: number;
    detail: string;
  };
}

export interface SpendingAnomaly {
  transactionId: string;
  date: string;
  category: string;
  amount: number;
  median: number;
  ratio: number;
  sampleCount: number;
  note: string;
  explanation: string;
}

export interface RenewalAlert {
  occurrence: SubscriptionOccurrence;
  daysUntil: number;
  urgency: 'today' | 'tomorrow' | 'soon';
}

export interface LucentAiPayload {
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
    cycle: SubscriptionCycle;
    category: string;
  }>;
}

export interface LucentAiResponse {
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
  source: 'ai' | 'fallback';
  modelUsed?: string;
  modelFallbackNote?: string;
  fallbackReason?: string;
  generatedAt: string;
  dataHash?: string;
}

export interface LucentAiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  factsCited?: string[];
  suggestions?: string[];
  followUpPrompts?: string[];
  source?: 'ai' | 'fallback';
  modelUsed?: string;
  modelFallbackNote?: string;
  fallbackReason?: string;
  errorCode?: string;
  timestamp: string;
}

export interface LucentAiStatus {
  configured: boolean;
  configuredModel: string;
  fallbackCandidates: string[];
  verifiedAvailableModels: string[];
  availabilityVerified?: boolean;
  statusError?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  variant: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}
