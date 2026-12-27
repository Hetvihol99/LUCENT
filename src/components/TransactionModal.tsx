import React, { useEffect, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../store/FinanceContext';
import { getCategoriesForType } from '../lib/categories';
import { paiseToCsvRupeeString, parseRupeeInputToPaise } from '../lib/currency';
import { isValidLocalDate } from '../lib/dates';
import type { TransactionType } from '../types/finance';

export function TransactionModal() {
  const {
    txModalOpen,
    editingTx,
    closeTxModal,
    activeToday,
    addTransaction,
    updateTransaction,
  } = useFinance();

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Food & Dining');
  const [date, setDate] = useState(activeToday);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!txModalOpen) return;
    if (editingTx) {
      setType(editingTx.type);
      setAmount(paiseToCsvRupeeString(editingTx.amount));
      setCategory(editingTx.category);
      setDate(editingTx.date);
      setNote(editingTx.note);
    } else {
      setType('expense');
      setAmount('');
      setCategory('Food & Dining');
      setDate(activeToday);
      setNote('');
    }
    setErrors({});
  }, [txModalOpen, editingTx, activeToday]);

  const categories = getCategoriesForType(type);

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextCats = getCategoriesForType(nextType);
    if (!nextCats.includes(category)) {
      setCategory(nextCats[0]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    const paise = parseRupeeInputToPaise(amount);
    if (paise === null || paise <= 0) {
      nextErrors.amount = 'Enter a valid positive amount in INR (up to 2 decimal places).';
    }
    if (!isValidLocalDate(date)) {
      nextErrors.date = 'Choose a real calendar date (YYYY-MM-DD).';
    }
    if (!categories.includes(category)) {
      nextErrors.category = 'Select a valid category.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (editingTx) {
      updateTransaction({
        ...editingTx,
        type,
        amount: paise!,
        category,
        date,
        note: note.trim(),
      });
    } else {
      addTransaction({
        type,
        amount: paise!,
        category,
        date,
        note: note.trim(),
      });
    }
    closeTxModal();
  };

  const isScheduled = isValidLocalDate(date) && date > activeToday;

  return (
    <BottomSheet
      open={txModalOpen}
      onClose={closeTxModal}
      title={editingTx ? 'Edit Transaction' : 'Add Transaction'}
      subtitle={isScheduled ? 'Dated after today — will be labelled Scheduled.' : 'Stored locally in integer paise (INR).'}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Type segmented control */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--glass-border)] bg-black/5 dark:bg-white/[0.04] p-1">
          {(['expense', 'income'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => handleTypeChange(t)}
              className={`min-h-[44px] rounded-lg text-sm font-semibold capitalize transition-colors ${
                type === t
                  ? t === 'income'
                    ? 'bg-[var(--accent-emerald)] text-[#05110C]'
                    : 'bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        {/* Amount */}
        <div>
          <label htmlFor="tx-amount" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Amount (₹)
          </label>
          <input
            id="tx-amount"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              if (errors.amount) setErrors((p) => ({ ...p, amount: '' }));
            }}
            className={`lucent-input min-h-[48px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-4 text-lg font-semibold tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] ${
              errors.amount ? 'shake-error' : ''
            }`}
          />
          {errors.amount && <p className="mt-1 text-xs text-[var(--danger)]">{errors.amount}</p>}
        </div>

        {/* Category + Date */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="tx-category" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Category
            </label>
            <select
              id="tx-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)] ${
                errors.category ? 'shake-error' : ''
              }`}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {errors.category && <p className="mt-1 text-xs text-[var(--danger)]">{errors.category}</p>}
          </div>

          <div>
            <label htmlFor="tx-date" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Date
            </label>
            <input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                if (errors.date) setErrors((p) => ({ ...p, date: '' }));
              }}
              className={`lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)] ${
                errors.date ? 'shake-error' : ''
              }`}
            />
            {errors.date && <p className="mt-1 text-xs text-[var(--danger)]">{errors.date}</p>}
          </div>
        </div>

        {/* Note */}
        <div>
          <label htmlFor="tx-note" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Note (optional, never sent to AI)
          </label>
          <input
            id="tx-note"
            type="text"
            maxLength={120}
            placeholder="e.g., Metro card top-up"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
          />
        </div>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={closeTxModal}
            className="min-h-[44px] rounded-xl border border-[var(--glass-border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-5 py-2 text-sm font-semibold text-[#05110C] transition-transform active:scale-95"
          >
            {editingTx ? 'Save Changes' : 'Save Transaction'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
