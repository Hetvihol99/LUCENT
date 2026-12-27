import React, { useEffect, useState } from 'react';
import { BottomSheet } from './BottomSheet';
import { useFinance } from '../store/FinanceContext';
import { EXPENSE_CATEGORIES } from '../lib/categories';
import { paiseToCsvRupeeString, parseRupeeInputToPaise } from '../lib/currency';
import { compareDates, isValidLocalDate } from '../lib/dates';
import { getCurrentPrice } from '../lib/subscriptions';
import type { SubscriptionCycle } from '../types/finance';

export function SubscriptionModal() {
  const {
    subModalOpen,
    editingSub,
    closeSubModal,
    activeToday,
    addSubscription,
    updateSubscription,
  } = useFinance();

  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [cycle, setCycle] = useState<SubscriptionCycle>('monthly');
  const [category, setCategory] = useState<string>('Subscriptions');
  const [startDate, setStartDate] = useState(activeToday);
  const [effectiveFrom, setEffectiveFrom] = useState(activeToday);
  const [endDate, setEndDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!subModalOpen) return;
    if (editingSub) {
      setName(editingSub.name);
      setAmount(paiseToCsvRupeeString(getCurrentPrice(editingSub, activeToday)));
      setCycle(editingSub.cycle);
      setCategory(editingSub.category);
      setStartDate(editingSub.startDate);
      setEffectiveFrom(activeToday);
      setEndDate(editingSub.endDate ?? '');
    } else {
      setName('');
      setAmount('');
      setCycle('monthly');
      setCategory('Subscriptions');
      setStartDate(activeToday);
      setEffectiveFrom(activeToday);
      setEndDate('');
    }
    setErrors({});
  }, [subModalOpen, editingSub, activeToday]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!name.trim()) {
      nextErrors.name = 'Enter a subscription or recurring bill name.';
    }
    const paise = parseRupeeInputToPaise(amount);
    if (paise === null || paise <= 0) {
      nextErrors.amount = 'Enter a valid positive amount in INR.';
    }
    if (!isValidLocalDate(startDate)) {
      nextErrors.startDate = 'Choose a valid start date (YYYY-MM-DD).';
    }
    if (editingSub && !isValidLocalDate(effectiveFrom)) {
      nextErrors.effectiveFrom = 'Choose a valid effective date for any price change.';
    }
    if (endDate && (!isValidLocalDate(endDate) || compareDates(endDate, startDate) < 0)) {
      nextErrors.endDate = 'End date must be on or after the start date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    if (editingSub) {
      const currentPaise = getCurrentPrice(editingSub, effectiveFrom);
      let nextHistory = [...editingSub.priceHistory];
      if (currentPaise !== paise!) {
        const idx = nextHistory.findIndex((p) => p.from === effectiveFrom);
        if (idx >= 0) {
          nextHistory[idx] = { from: effectiveFrom, amount: paise! };
        } else {
          nextHistory.push({ from: effectiveFrom, amount: paise! });
        }
        nextHistory.sort((a, b) => compareDates(a.from, b.from));
      }

      updateSubscription({
        ...editingSub,
        name: name.trim(),
        priceHistory: nextHistory,
        cycle,
        category,
        startDate,
        endDate: endDate.trim() ? endDate.trim() : null,
      });
    } else {
      addSubscription({
        name: name.trim(),
        priceHistory: [{ from: startDate, amount: paise! }],
        cycle,
        category,
        startDate,
        pauses: [],
        endDate: endDate.trim() ? endDate.trim() : null,
      });
    }

    closeSubModal();
  };

  return (
    <BottomSheet
      open={subModalOpen}
      onClose={closeSubModal}
      title={editingSub ? 'Edit Subscription' : 'Add Subscription'}
      subtitle="Covers recurring bills, rent, EMIs, and digital subscriptions."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="sub-name" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Name
          </label>
          <input
            id="sub-name"
            type="text"
            maxLength={80}
            placeholder="e.g., Flat Rent, Netflix, Cult.fit"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((p) => ({ ...p, name: '' }));
            }}
            className={`lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] ${
              errors.name ? 'shake-error' : ''
            }`}
          />
          {errors.name && <p className="mt-1 text-xs text-[var(--danger)]">{errors.name}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-amount" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Amount (₹)
            </label>
            <input
              id="sub-amount"
              type="text"
              inputMode="decimal"
              placeholder="499"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (errors.amount) setErrors((p) => ({ ...p, amount: '' }));
              }}
              className={`lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3.5 text-sm font-semibold tabular-nums text-[var(--text-primary)] ${
                errors.amount ? 'shake-error' : ''
              }`}
            />
            {errors.amount && <p className="mt-1 text-xs text-[var(--danger)]">{errors.amount}</p>}
          </div>

          <div>
            <label htmlFor="sub-cycle" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Billing cycle
            </label>
            <select
              id="sub-cycle"
              value={cycle}
              onChange={(e) => setCycle(e.target.value as SubscriptionCycle)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
            >
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sub-category" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Category
            </label>
            <select
              id="sub-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="sub-start" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Anchor billing start date
            </label>
            <input
              id="sub-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (errors.startDate) setErrors((p) => ({ ...p, startDate: '' }));
              }}
              className={`lucent-input min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)] ${
                errors.startDate ? 'shake-error' : ''
              }`}
            />
            {errors.startDate && <p className="mt-1 text-xs text-[var(--danger)]">{errors.startDate}</p>}
          </div>
        </div>

        {editingSub && (
          <div>
            <label htmlFor="sub-effective" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Price change effective from (never retroactive)
            </label>
            <input
              id="sub-effective"
              type="date"
              value={effectiveFrom}
              onChange={(e) => setEffectiveFrom(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
            />
            {errors.effectiveFrom && <p className="mt-1 text-xs text-[var(--danger)]">{errors.effectiveFrom}</p>}
          </div>
        )}

        <div>
          <label htmlFor="sub-end" className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            End date (optional)
          </label>
          <input
            id="sub-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--glass-border)] bg-[var(--input-bg)] px-3 text-sm text-[var(--text-primary)]"
          />
          {errors.endDate && <p className="mt-1 text-xs text-[var(--danger)]">{errors.endDate}</p>}
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          Charges are generated dynamically from the anchor date (31 Jan → 28/29 Feb → 31 Mar). No duplicate transactions are ever stored.
        </p>

        <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={closeSubModal}
            className="min-h-[44px] rounded-xl border border-[var(--glass-border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="min-h-[44px] rounded-xl bg-[var(--accent-emerald)] px-5 py-2 text-sm font-semibold text-[#05110C] transition-transform active:scale-95"
          >
            {editingSub ? 'Save Subscription' : 'Add Subscription'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
