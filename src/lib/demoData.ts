import type { BudgetMonth, Subscription, Transaction } from '../types/finance';
import {
  addMonthsToMonth,
  formatLocalDate,
  getDaysInMonth,
  getMonthFromDate,
  parseMonthParts,
} from './dates';
import { rupeesToPaise } from './currency';

export interface DemoDataset {
  transactions: Transaction[];
  subscriptions: Subscription[];
  budgets: BudgetMonth[];
}

function clampDay(monthStr: string, day: number): string {
  const mp = parseMonthParts(monthStr);
  if (!mp) return `${monthStr}-01`;
  const maxDay = getDaysInMonth(mp.year, mp.month);
  return formatLocalDate(mp.year, mp.month, Math.max(1, Math.min(day, maxDay)));
}

/**
 * Generates 6 months of realistic Indian young-professional financial data
 * relative to `activeToday`.
 *
 * Guarantees:
 * - Deterministic IDs (prefix `demo-`) so reloading demo data never duplicates entries.
 * - 6 subscriptions, including 1 yearly subscription.
 * - One category at >= 80% utilisation (Transport).
 * - One exceeded category budget (Food & Dining).
 * - One detectable spending anomaly (> 2.5× 90-day category median with >= 5 prior samples).
 */
export function generateDemoDataset(activeToday: string): DemoDataset {
  const activeMonth = getMonthFromDate(activeToday);
  const currentDay = Number(activeToday.slice(8, 10));

  const months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    months.push(addMonthsToMonth(activeMonth, -i));
  }

  const oldestMonth = months[0];
  const baseCreated = Date.now() - 180 * 86400000;

  const subscriptions: Subscription[] = [
    {
      id: 'demo-sub-rent',
      name: '2BHK Flat Rent',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(18000) }],
      cycle: 'monthly',
      category: 'Housing & Rent',
      startDate: clampDay(oldestMonth, 1),
      pauses: [],
      endDate: null,
    },
    {
      id: 'demo-sub-broadband',
      name: 'JioFiber Broadband',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(999) }],
      cycle: 'monthly',
      category: 'Utilities',
      startDate: clampDay(oldestMonth, 5),
      pauses: [],
      endDate: null,
    },
    {
      id: 'demo-sub-spotify',
      name: 'Spotify Duo',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(149) }],
      cycle: 'monthly',
      category: 'Subscriptions',
      startDate: clampDay(oldestMonth, Math.min(28, currentDay + 2 > 28 ? 14 : currentDay + 2)),
      pauses: [],
      endDate: null,
    },
    {
      id: 'demo-sub-netflix',
      name: 'Netflix Standard',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(499) }],
      cycle: 'monthly',
      category: 'Entertainment',
      startDate: clampDay(oldestMonth, Math.min(28, currentDay)),
      pauses: [],
      endDate: null,
    },
    {
      id: 'demo-sub-gym',
      name: 'Cult.fit Pass',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(1500) }],
      cycle: 'monthly',
      category: 'Health',
      startDate: clampDay(oldestMonth, Math.min(28, currentDay + 1 > 28 ? 15 : currentDay + 1)),
      pauses: [],
      endDate: null,
    },
    {
      id: 'demo-sub-prime',
      name: 'Amazon Prime Annual',
      priceHistory: [{ from: `${oldestMonth}-01`, amount: rupeesToPaise(1499) }],
      cycle: 'yearly',
      category: 'Subscriptions',
      startDate: clampDay(activeMonth, Math.min(28, currentDay + 5 > 28 ? 25 : currentDay + 5)),
      pauses: [],
      endDate: null,
    },
  ];

  const transactions: Transaction[] = [];
  let seq = 1;
  const pushTx = (
    type: Transaction['type'],
    category: string,
    rupees: number,
    date: string,
    note: string
  ) => {
    transactions.push({
      id: `demo-tx-${seq}`,
      type,
      amount: rupeesToPaise(rupees),
      category,
      date,
      note,
      createdAt: baseCreated + seq * 60000,
    });
    seq++;
  };

  // Historical 5 months (index 0..4)
  for (let idx = 0; idx < 5; idx++) {
    const m = months[idx];
    pushTx('income', 'Salary', 72000, clampDay(m, 1), 'Monthly salary credit');
    if (idx % 2 === 1) {
      pushTx('income', 'Freelance', 9500, clampDay(m, 18), 'UI consulting milestone');
    }

    // Regular food & dining entries (around ₹400–₹750, establishing median ~₹550)
    pushTx('expense', 'Food & Dining', 480, clampDay(m, 3), 'Swiggy dinner order');
    pushTx('expense', 'Food & Dining', 620, clampDay(m, 9), 'South Indian cafe brunch');
    pushTx('expense', 'Food & Dining', 540, clampDay(m, 15), 'Office team lunch');
    pushTx('expense', 'Food & Dining', 710, clampDay(m, 22), 'Weekend biryani & dessert');

    // Groceries
    pushTx('expense', 'Groceries', 1850, clampDay(m, 4), 'Blinkit monthly staples');
    pushTx('expense', 'Groceries', 1420, clampDay(m, 16), 'Fresh vegetables & dairy');

    // Transport
    pushTx('expense', 'Transport', 1200, clampDay(m, 6), 'Metro card top-up');
    pushTx('expense', 'Transport', 890 + idx * 40, clampDay(m, 19), 'Uber & auto commutes');

    // Utilities
    pushTx('expense', 'Utilities', 1450 + idx * 60, clampDay(m, 11), 'Electricity bill');

    // Shopping & Personal Care
    if (idx !== 2) {
      pushTx('expense', 'Shopping', 1900 + idx * 150, clampDay(m, 20), 'Apparel & home essentials');
    }
    pushTx('expense', 'Personal Care', 650, clampDay(m, 25), 'Grooming & pharmacy');
  }

  // Current active month (index 5) — all dated <= activeToday except one scheduled entry
  const safePastDay = (d: number) => clampDay(activeMonth, Math.min(d, Math.max(1, currentDay)));

  pushTx('income', 'Salary', 72000, clampDay(activeMonth, 1), 'Monthly salary credit');

  // Food & Dining — exceeds ₹5,000 category budget AND includes a clear anomaly (>2.5× ~₹550 median)
  pushTx('expense', 'Food & Dining', 520, safePastDay(2), 'Quick dosa breakfast & coffee');
  pushTx('expense', 'Food & Dining', 640, safePastDay(3), 'Zomato bowl delivery');
  // Detectable anomaly: ₹4,850 celebration dinner (> 8× prior median of ~₹580)
  pushTx(
    'expense',
    'Food & Dining',
    4850,
    safePastDay(Math.max(2, currentDay - 1)),
    'Family anniversary dinner'
  );

  // Transport — at ~85% of ₹3,000 category budget (₹2,550)
  pushTx('expense', 'Transport', 1200, safePastDay(2), 'Metro smart card recharge');
  pushTx('expense', 'Transport', 1350, safePastDay(Math.max(1, currentDay - 2)), 'Airport cab ride');

  // Groceries
  pushTx('expense', 'Groceries', 1760, safePastDay(Math.max(1, currentDay - 3)), 'BigBasket essentials');

  // Utilities
  pushTx('expense', 'Utilities', 1380, safePastDay(Math.max(1, currentDay - 4)), 'BESCOM electricity bill');

  // One future scheduled transaction if room left in month
  if (currentDay < getDaysInMonth(Number(activeMonth.slice(0, 4)), Number(activeMonth.slice(5, 7)))) {
    pushTx(
      'expense',
      'Shopping',
      2200,
      clampDay(activeMonth, Math.min(getDaysInMonth(Number(activeMonth.slice(0, 4)), Number(activeMonth.slice(5, 7))), currentDay + 3)),
      'Running shoes pickup'
    );
  }

  const budgets: BudgetMonth[] = [
    {
      month: months[0],
      overall: rupeesToPaise(45000),
      categories: {
        'Housing & Rent': rupeesToPaise(18000),
        'Food & Dining': rupeesToPaise(5000),
        Groceries: rupeesToPaise(4500),
        Transport: rupeesToPaise(3000),
        Utilities: rupeesToPaise(3000),
        Entertainment: rupeesToPaise(1500),
        Health: rupeesToPaise(2000),
        Shopping: rupeesToPaise(3500),
        Subscriptions: rupeesToPaise(2000),
      },
    },
    {
      month: activeMonth,
      overall: rupeesToPaise(45000),
      categories: {
        'Housing & Rent': rupeesToPaise(18000),
        'Food & Dining': rupeesToPaise(5000), // exceeded (₹6,010)
        Groceries: rupeesToPaise(4500),
        Transport: rupeesToPaise(3000), // warning (~85% at ₹2,550)
        Utilities: rupeesToPaise(3000),
        Entertainment: rupeesToPaise(1500),
        Health: rupeesToPaise(2000),
        Shopping: rupeesToPaise(3500),
        Subscriptions: rupeesToPaise(2000),
      },
    },
  ];

  return { transactions, subscriptions, budgets };
}
