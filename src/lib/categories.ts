import type { TransactionType } from '../types/finance';

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries',
  'Transport',
  'Housing & Rent',
  'Utilities',
  'Entertainment',
  'Shopping',
  'Health',
  'Subscriptions',
  'Travel',
  'Education',
  'Personal Care',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Bonus',
  'Dividends',
  'Refund',
  'Gift',
  'Other Income',
] as const;

export const ALL_CATEGORIES: string[] = [
  ...EXPENSE_CATEGORIES,
  ...INCOME_CATEGORIES,
];

export function getCategoriesForType(type: TransactionType): string[] {
  return type === 'income' ? [...INCOME_CATEGORIES] : [...EXPENSE_CATEGORIES];
}

export function isValidCategoryForType(category: string, type: TransactionType): boolean {
  const list = getCategoriesForType(type);
  return list.some((c) => c.toLowerCase() === category.trim().toLowerCase());
}

export function normalizeCategoryForType(category: string, type: TransactionType): string | null {
  const trimmed = category.trim().toLowerCase();
  const list = getCategoriesForType(type);
  return list.find((c) => c.toLowerCase() === trimmed) ?? null;
}

export const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#34E0A1',
  Groceries: '#10B981',
  Transport: '#38D5F5',
  'Housing & Rent': '#60A5FA',
  Utilities: '#818CF8',
  Entertainment: '#A78BFA',
  Shopping: '#F472B6',
  Health: '#FB7185',
  Subscriptions: '#2DD4BF',
  Travel: '#FBBF24',
  Education: '#34D399',
  'Personal Care': '#C084FC',
  Other: '#94A3B8',
  Salary: '#34E0A1',
  Freelance: '#38D5F5',
  Bonus: '#2DD4BF',
  Dividends: '#60A5FA',
  Refund: '#A78BFA',
  Gift: '#F472B6',
  'Other Income': '#94A3B8',
};

export function getCategoryColor(category: string, index = 0): string {
  if (CATEGORY_COLORS[category]) return CATEGORY_COLORS[category];
  const fallback = ['#34E0A1', '#38D5F5', '#60A5FA', '#A78BFA', '#F472B6', '#FBBF24', '#94A3B8'];
  return fallback[index % fallback.length];
}
