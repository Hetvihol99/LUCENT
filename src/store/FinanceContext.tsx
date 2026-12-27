import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AppSettings,
  BudgetMonth,
  LucentAiChatMessage,
  LucentAiResponse,
  PageId,
  PersistedDataV1,
  Subscription,
  ThemeMode,
  ToastMessage,
  Transaction,
} from '../types/finance';
import {
  evaluateBudgetChain,
  evaluateBudgetForMonth,
} from '../lib/calculations';
import { getMonthFromDate, getRealToday, isValidLocalDate } from '../lib/dates';
import { generateDemoDataset } from '../lib/demoData';
import {
  backupCorruptedDataAndReset,
  clearAllPersistedData,
  createEmptyData,
  CURRENT_VERSION,
  loadPersistedData,
  savePersistedData,
} from '../lib/storage';

export type ShowMathTopic =
  | { type: 'safe-to-spend'; month?: string }
  | { type: 'forecast'; month?: string }
  | { type: 'carry-over'; month: string }
  | { type: 'health-score' };

interface UndoSnapshot {
  label: string;
  transactions: Transaction[];
  subscriptions: Subscription[];
  budgets: BudgetMonth[];
}

interface FinanceContextValue {
  data: PersistedDataV1;
  activeToday: string;
  activeMonth: string;
  isSimulatedDate: boolean;
  page: PageId;
  setPage: (p: PageId) => void;
  corrupted: { raw?: string; message?: string } | null;
  recoverCorruptedStorage: () => void;

  // Modals / global actions
  txModalOpen: boolean;
  editingTx: Transaction | null;
  openAddTx: () => void;
  openEditTx: (tx: Transaction) => void;
  closeTxModal: () => void;

  subModalOpen: boolean;
  editingSub: Subscription | null;
  openAddSub: () => void;
  openEditSub: (sub: Subscription) => void;
  closeSubModal: () => void;

  csvModalOpen: boolean;
  csvModalInitialTab: 'export' | 'import';
  openCsvModal: (tab?: 'export' | 'import') => void;
  closeCsvModal: () => void;

  mathTopic: ShowMathTopic | null;
  openShowMath: (topic: ShowMathTopic) => void;
  closeShowMath: () => void;

  // Mutations
  addTransaction: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
  updateTransaction: (tx: Transaction) => void;
  deleteTransaction: (id: string) => void;
  importTransactions: (txs: Array<Omit<Transaction, 'id' | 'createdAt'>>) => number;

  addSubscription: (sub: Omit<Subscription, 'id'>) => void;
  updateSubscription: (sub: Subscription) => void;
  pauseSubscription: (id: string, start: string) => void;
  resumeSubscription: (id: string, endDateInclusive: string) => void;
  endSubscription: (id: string, endDateInclusive: string) => void;
  deleteSubscription: (id: string) => void;

  upsertBudgetMonth: (budget: BudgetMonth) => void;
  updateCategoryBudget: (month: string, category: string, amountPaise: number) => void;

  updateSettings: (partial: Partial<AppSettings>) => void;
  setTheme: (theme: ThemeMode) => void;
  setSimulatedDate: (date: string | null) => void;
  resetSimulatedDate: () => void;

  loadDemoData: () => void;
  startFresh: () => void;
  clearAllData: () => void;

  canUndo: boolean;
  lastUndoLabel: string | null;
  undo: () => void;

  toasts: ToastMessage[];
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;

  // AI result state (held in memory per session so stale notice tracks mutations accurately)
  aiResult: LucentAiResponse | null;
  setAiResult: (res: LucentAiResponse | null) => void;
  aiMessages: LucentAiChatMessage[];
  addAiMessage: (msg: LucentAiChatMessage) => void;
  clearAiMessages: () => void;
  resolvedTheme: 'dark' | 'light';
  dataRevision: number;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function FinanceProvider({ children }: { children: React.ReactNode }) {
  const initialLoad = useMemo(() => loadPersistedData(), []);

  const [data, setData] = useState<PersistedDataV1>(initialLoad.data);
  const [corrupted, setCorrupted] = useState<{ raw?: string; message?: string } | null>(
    initialLoad.status === 'corrupted'
      ? { raw: initialLoad.corruptedRaw, message: initialLoad.errorMessage }
      : null
  );

  const [page, setPage] = useState<PageId>('home');
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [dataRevision, setDataRevision] = useState(0);
  const [aiResult, setAiResult] = useState<LucentAiResponse | null>(null);
  const [aiMessages, setAiMessages] = useState<LucentAiChatMessage[]>([]);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true
  );

  // Modal states
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | null>(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvModalInitialTab, setCsvModalInitialTab] = useState<'export' | 'import'>('export');
  const [mathTopic, setMathTopic] = useState<ShowMathTopic | null>(null);

  // Track crossed alert keys so we only toast on the FIRST time a threshold is crossed
  const crossedAlertsRef = useRef<Set<string>>(new Set());
  const skipPersistRef = useRef<boolean>(initialLoad.status === 'corrupted');
  const initializedAlertsRef = useRef(false);

  const activeToday = useMemo(() => {
    const sim = data.settings.simulatedDate;
    if (sim && isValidLocalDate(sim)) return sim;
    return getRealToday();
  }, [data.settings.simulatedDate]);

  const activeMonth = useMemo(() => getMonthFromDate(activeToday), [activeToday]);
  const isSimulatedDate = Boolean(data.settings.simulatedDate && isValidLocalDate(data.settings.simulatedDate));

  // Track OS color scheme when theme is 'system'
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme: 'dark' | 'light' =
    data.settings.theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : data.settings.theme;

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#050608' : '#F1F3F5');
    }
  }, [resolvedTheme]);

  // Persist to localStorage (NEVER overwrite corrupted storage!)
  useEffect(() => {
    if (skipPersistRef.current) return;
    savePersistedData(data);
  }, [data]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = makeId('toast');
      const durationMs = toast.durationMs ?? (toast.actionLabel ? 6500 : 4000);
      setToasts((prev) => [...prev.slice(-3), { ...toast, id, durationMs }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, durationMs);
    },
    []
  );

  // Seed initial alert set on first mount so pre-existing alerts don't spam toasts
  useEffect(() => {
    if (initializedAlertsRef.current) return;
    initializedAlertsRef.current = true;
    const ev = evaluateBudgetForMonth(
      data.budgets,
      data.transactions,
      data.subscriptions,
      activeMonth,
      activeToday,
      data.settings.carryOver
    );
    if (ev.overallAlert === 'warning') {
      crossedAlertsRef.current.add(`${activeMonth}:overall:warning`);
    } else if (ev.overallAlert === 'exceeded') {
      crossedAlertsRef.current.add(`${activeMonth}:overall:warning`);
      crossedAlertsRef.current.add(`${activeMonth}:overall:exceeded`);
    }
    for (const ca of ev.categoryAlerts) {
      crossedAlertsRef.current.add(`${activeMonth}:${ca.category}:warning`);
      if (ca.status === 'exceeded') {
        crossedAlertsRef.current.add(`${activeMonth}:${ca.category}:exceeded`);
      }
    }
  }, [activeMonth, activeToday, data.budgets, data.settings.carryOver, data.subscriptions, data.transactions]);

  const checkNewBudgetThresholdCrossings = useCallback(
    (next: PersistedDataV1, refToday: string) => {
      const refMonth = getMonthFromDate(refToday);
      const chain = evaluateBudgetChain(
        next.budgets,
        next.transactions,
        next.subscriptions,
        refToday,
        next.settings.carryOver,
        refMonth
      );
      const ev = chain.find((c) => c.month === refMonth);
      if (!ev) return;

      const warnKey = `${refMonth}:overall:warning`;
      const excKey = `${refMonth}:overall:exceeded`;
      if (ev.overallAlert === 'exceeded' && !crossedAlertsRef.current.has(excKey)) {
        crossedAlertsRef.current.add(warnKey);
        crossedAlertsRef.current.add(excKey);
        pushToast({
          message: `Overall budget exceeded (${Math.round(ev.overallUtilisation * 100)}% used).`,
          variant: 'error',
        });
      } else if (ev.overallAlert === 'warning' && !crossedAlertsRef.current.has(warnKey)) {
        crossedAlertsRef.current.add(warnKey);
        pushToast({
          message: `Overall budget reached ${Math.round(ev.overallUtilisation * 100)}% utilisation.`,
          variant: 'warning',
        });
      }

      for (const ca of ev.categoryAlerts) {
        const cWarn = `${refMonth}:${ca.category}:warning`;
        const cExc = `${refMonth}:${ca.category}:exceeded`;
        if (ca.status === 'exceeded' && !crossedAlertsRef.current.has(cExc)) {
          crossedAlertsRef.current.add(cWarn);
          crossedAlertsRef.current.add(cExc);
          pushToast({
            message: `${ca.category} budget exceeded (${Math.round(ca.utilisation * 100)}%).`,
            variant: 'error',
          });
        } else if (ca.status === 'warning' && !crossedAlertsRef.current.has(cWarn)) {
          crossedAlertsRef.current.add(cWarn);
          pushToast({
            message: `${ca.category} budget reached ${Math.round(ca.utilisation * 100)}%.`,
            variant: 'warning',
          });
        }
      }
    },
    [pushToast]
  );

  const pushUndoSnapshot = useCallback((label: string, current: PersistedDataV1) => {
    setUndoStack((prev) => [
      ...prev.slice(-19),
      {
        label,
        transactions: current.transactions,
        subscriptions: current.subscriptions,
        budgets: current.budgets,
      },
    ]);
  }, []);

  const undo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setData((curr) => ({
        ...curr,
        transactions: last.transactions,
        subscriptions: last.subscriptions,
        budgets: last.budgets,
      }));
      setDataRevision((r) => r + 1);
      pushToast({ message: `Undid: ${last.label}`, variant: 'info' });
      return prev.slice(0, -1);
    });
  }, [pushToast]);

  const mutateWithUndo = useCallback(
    (label: string, updater: (prev: PersistedDataV1) => PersistedDataV1, toastMsg?: string) => {
      setData((prev) => {
        pushUndoSnapshot(label, prev);
        const next = { ...updater(prev), initialized: true };
        window.setTimeout(() => {
          const refToday =
            next.settings.simulatedDate && isValidLocalDate(next.settings.simulatedDate)
              ? next.settings.simulatedDate
              : getRealToday();
          checkNewBudgetThresholdCrossings(next, refToday);
        }, 0);
        return next;
      });
      setDataRevision((r) => r + 1);
      if (toastMsg) {
        pushToast({
          message: toastMsg,
          variant: 'success',
          actionLabel: 'Undo',
          onAction: () => {
            undo();
          },
        });
      }
    },
    [checkNewBudgetThresholdCrossings, pushToast, pushUndoSnapshot, undo]
  );

  const addTransaction = useCallback(
    (tx: Omit<Transaction, 'id' | 'createdAt'>) => {
      const full: Transaction = {
        ...tx,
        id: makeId('tx'),
        createdAt: Date.now(),
      };
      mutateWithUndo(
        `Added ${tx.type} (${tx.category})`,
        (prev) => ({
          ...prev,
          transactions: [...prev.transactions, full],
        }),
        `Saved ${tx.type} in ${tx.category}.`
      );
    },
    [mutateWithUndo]
  );

  const updateTransaction = useCallback(
    (tx: Transaction) => {
      mutateWithUndo(
        `Updated ${tx.category}`,
        (prev) => ({
          ...prev,
          transactions: prev.transactions.map((t) => (t.id === tx.id ? tx : t)),
        }),
        'Transaction updated.'
      );
    },
    [mutateWithUndo]
  );

  const deleteTransaction = useCallback(
    (id: string) => {
      const existing = data.transactions.find((t) => t.id === id);
      mutateWithUndo(
        `Deleted ${existing?.category ?? 'transaction'}`,
        (prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== id),
        }),
        'Transaction deleted.'
      );
    },
    [data.transactions, mutateWithUndo]
  );

  const importTransactions = useCallback(
    (txs: Array<Omit<Transaction, 'id' | 'createdAt'>>): number => {
      if (txs.length === 0) return 0;
      const now = Date.now();
      const created: Transaction[] = txs.map((t, idx) => ({
        ...t,
        id: makeId('imp'),
        createdAt: now + idx,
      }));
      mutateWithUndo(
        `Imported ${created.length} CSV row(s)`,
        (prev) => ({
          ...prev,
          transactions: [...prev.transactions, ...created],
        })
      );
      return created.length;
    },
    [mutateWithUndo]
  );

  const addSubscription = useCallback(
    (sub: Omit<Subscription, 'id'>) => {
      const full: Subscription = { ...sub, id: makeId('sub') };
      mutateWithUndo(
        `Added subscription ${sub.name}`,
        (prev) => ({
          ...prev,
          subscriptions: [...prev.subscriptions, full],
        }),
        `Added ${sub.name}.`
      );
    },
    [mutateWithUndo]
  );

  const updateSubscription = useCallback(
    (sub: Subscription) => {
      mutateWithUndo(
        `Updated subscription ${sub.name}`,
        (prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.map((s) => (s.id === sub.id ? sub : s)),
        }),
        `Updated ${sub.name}.`
      );
    },
    [mutateWithUndo]
  );

  const pauseSubscription = useCallback(
    (id: string, start: string) => {
      mutateWithUndo(
        'Paused subscription',
        (prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.map((s) => {
            if (s.id !== id) return s;
            const hasOpen = s.pauses.some((p) => p.end === null);
            if (hasOpen) return s;
            return { ...s, pauses: [...s.pauses, { start, end: null }] };
          }),
        }),
        'Subscription paused.'
      );
    },
    [mutateWithUndo]
  );

  const resumeSubscription = useCallback(
    (id: string, endDateInclusive: string) => {
      mutateWithUndo(
        'Resumed subscription',
        (prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.map((s) => {
            if (s.id !== id) return s;
            return {
              ...s,
              pauses: s.pauses
                .map((p) => {
                  if (p.end !== null) return p;
                  if (endDateInclusive < p.start) return null;
                  return { ...p, end: endDateInclusive };
                })
                .filter((p): p is { start: string; end: string | null } => p !== null),
            };
          }),
        }),
        'Subscription resumed.'
      );
    },
    [mutateWithUndo]
  );

  const endSubscription = useCallback(
    (id: string, endDateInclusive: string) => {
      mutateWithUndo(
        'Ended subscription',
        (prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.map((s) =>
            s.id === id ? { ...s, endDate: endDateInclusive } : s
          ),
        }),
        'Subscription ended. Earlier history is preserved.'
      );
    },
    [mutateWithUndo]
  );

  const deleteSubscription = useCallback(
    (id: string) => {
      const target = data.subscriptions.find((s) => s.id === id);
      mutateWithUndo(
        `Deleted subscription ${target?.name ?? ''}`,
        (prev) => ({
          ...prev,
          subscriptions: prev.subscriptions.filter((s) => s.id !== id),
        }),
        `Deleted ${target?.name ?? 'subscription'}.`
      );
    },
    [data.subscriptions, mutateWithUndo]
  );

  const upsertBudgetMonth = useCallback(
    (budget: BudgetMonth) => {
      mutateWithUndo(
        `Updated budget for ${budget.month}`,
        (prev) => {
          const exists = prev.budgets.some((b) => b.month === budget.month);
          const budgets = exists
            ? prev.budgets.map((b) => (b.month === budget.month ? budget : b))
            : [...prev.budgets, budget];
          return { ...prev, budgets };
        },
        `Budget saved for ${budget.month}.`
      );
    },
    [mutateWithUndo]
  );

  const updateCategoryBudget = useCallback(
    (month: string, category: string, amountPaise: number) => {
      mutateWithUndo(
        `Updated ${category} budget`,
        (prev) => {
          const existing = prev.budgets.find((b) => b.month === month);
          if (existing) {
            const nextCats = { ...existing.categories };
            if (amountPaise <= 0) {
              delete nextCats[category];
            } else {
              nextCats[category] = Math.round(amountPaise);
            }
            return {
              ...prev,
              budgets: prev.budgets.map((b) =>
                b.month === month ? { ...b, categories: nextCats } : b
              ),
            };
          }
          // Inherit base overall and categories from latest earlier month if present
          const earlier = prev.budgets
            .filter((b) => b.month < month)
            .sort((a, b) => (a.month > b.month ? -1 : 1))[0];
          const nextCats = { ...(earlier?.categories ?? {}) };
          if (amountPaise <= 0) delete nextCats[category];
          else nextCats[category] = Math.round(amountPaise);
          return {
            ...prev,
            budgets: [
              ...prev.budgets,
              {
                month,
                overall: earlier?.overall ?? Math.round(amountPaise),
                categories: nextCats,
              },
            ],
          };
        },
        `${category} budget updated.`
      );
    },
    [mutateWithUndo]
  );

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...partial },
    }));
    setDataRevision((r) => r + 1);
  }, []);

  const setTheme = useCallback(
    (theme: ThemeMode) => {
      updateSettings({ theme });
    },
    [updateSettings]
  );

  const setSimulatedDate = useCallback(
    (date: string | null) => {
      if (date && !isValidLocalDate(date)) return;
      updateSettings({ simulatedDate: date });
      if (date) {
        pushToast({ message: `Simulated date set to ${date}.`, variant: 'info' });
      } else {
        pushToast({ message: 'Returned to today.', variant: 'info' });
      }
    },
    [pushToast, updateSettings]
  );

  const resetSimulatedDate = useCallback(() => {
    setSimulatedDate(null);
  }, [setSimulatedDate]);

  const loadDemoData = useCallback(() => {
    skipPersistRef.current = false;
    setCorrupted(null);
    const refToday =
      data.settings.simulatedDate && isValidLocalDate(data.settings.simulatedDate)
        ? data.settings.simulatedDate
        : getRealToday();
    const demo = generateDemoDataset(refToday);
    crossedAlertsRef.current.clear();
    setUndoStack([]);
    setAiResult(null);
    setAiMessages([]);
    setData((prev) => {
      const next: PersistedDataV1 = {
        version: CURRENT_VERSION,
        initialized: true,
        transactions: demo.transactions,
        subscriptions: demo.subscriptions,
        budgets: demo.budgets,
        settings: prev.settings,
      };
      // Seed alerts so initial demo load doesn't fire a burst of toasts
      const ev = evaluateBudgetForMonth(
        next.budgets,
        next.transactions,
        next.subscriptions,
        getMonthFromDate(refToday),
        refToday,
        next.settings.carryOver
      );
      for (const ca of ev.categoryAlerts) {
        crossedAlertsRef.current.add(`${getMonthFromDate(refToday)}:${ca.category}:warning`);
        if (ca.status === 'exceeded') {
          crossedAlertsRef.current.add(`${getMonthFromDate(refToday)}:${ca.category}:exceeded`);
        }
      }
      return next;
    });
    setDataRevision((r) => r + 1);
    pushToast({ message: 'Demo data loaded (6 months, 6 subscriptions).', variant: 'success' });
  }, [data.settings.simulatedDate, pushToast]);

  const startFresh = useCallback(() => {
    skipPersistRef.current = false;
    setCorrupted(null);
    setData((prev) => ({
      ...prev,
      version: CURRENT_VERSION,
      initialized: true,
    }));
  }, []);

  const clearAllData = useCallback(() => {
    skipPersistRef.current = false;
    setCorrupted(null);
    crossedAlertsRef.current.clear();
    setUndoStack([]);
    setAiResult(null);
    const empty = createEmptyData();
    const preservedTheme = data.settings.theme;
    const cleared: PersistedDataV1 = {
      ...empty,
      initialized: true,
      settings: {
        ...empty.settings,
        theme: preservedTheme,
        simulatedDate: null,
        carryOver: true,
      },
    };
    clearAllPersistedData();
    savePersistedData(cleared);
    setData(cleared);
    setAiMessages([]);
    setDataRevision((r) => r + 1);
    pushToast({ message: 'All financial data cleared.', variant: 'info' });
  }, [data.settings.theme, pushToast]);

  const recoverCorruptedStorage = useCallback(() => {
    backupCorruptedDataAndReset(corrupted?.raw);
    skipPersistRef.current = false;
    setCorrupted(null);
    const fresh = { ...createEmptyData(), initialized: false };
    setData(fresh);
    savePersistedData(fresh);
    pushToast({ message: 'Corrupted payload backed up safely. Fresh store ready.', variant: 'info' });
  }, [corrupted?.raw, pushToast]);

  const value: FinanceContextValue = {
    data,
    activeToday,
    activeMonth,
    isSimulatedDate,
    page,
    setPage,
    corrupted,
    recoverCorruptedStorage,
    txModalOpen,
    editingTx,
    openAddTx: () => {
      setEditingTx(null);
      setTxModalOpen(true);
    },
    openEditTx: (tx) => {
      setEditingTx(tx);
      setTxModalOpen(true);
    },
    closeTxModal: () => {
      setTxModalOpen(false);
      setEditingTx(null);
    },
    subModalOpen,
    editingSub,
    openAddSub: () => {
      setEditingSub(null);
      setSubModalOpen(true);
    },
    openEditSub: (sub) => {
      setEditingSub(sub);
      setSubModalOpen(true);
    },
    closeSubModal: () => {
      setSubModalOpen(false);
      setEditingSub(null);
    },
    csvModalOpen,
    csvModalInitialTab,
    openCsvModal: (tab = 'export') => {
      setCsvModalInitialTab(tab);
      setCsvModalOpen(true);
    },
    closeCsvModal: () => setCsvModalOpen(false),
    mathTopic,
    openShowMath: (topic) => setMathTopic(topic),
    closeShowMath: () => setMathTopic(null),
    addTransaction,
    updateTransaction,
    deleteTransaction,
    importTransactions,
    addSubscription,
    updateSubscription,
    pauseSubscription,
    resumeSubscription,
    endSubscription,
    deleteSubscription,
    upsertBudgetMonth,
    updateCategoryBudget,
    updateSettings,
    setTheme,
    setSimulatedDate,
    resetSimulatedDate,
    loadDemoData,
    startFresh,
    clearAllData,
    canUndo: undoStack.length > 0,
    lastUndoLabel: undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null,
    undo,
    toasts,
    pushToast,
    dismissToast,
    aiResult,
    setAiResult,
    aiMessages,
    addAiMessage: (msg) => setAiMessages((prev) => [...prev, msg]),
    clearAiMessages: () => setAiMessages([]),
    resolvedTheme,
    dataRevision,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance must be used inside FinanceProvider');
  return ctx;
}
