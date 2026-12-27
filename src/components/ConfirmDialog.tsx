import { BottomSheet } from './BottomSheet';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  confirmVariant?: 'danger' | 'primary';
  onConfirm: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
}

export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  confirmVariant = 'danger',
  onConfirm,
  secondaryActionLabel,
  onSecondaryAction,
}: ConfirmDialogProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title} maxWidthClass="sm:max-w-md">
      <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{description}</p>

      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-xl border border-[var(--glass-border)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          Cancel
        </button>

        {secondaryActionLabel && onSecondaryAction && (
          <button
            type="button"
            onClick={() => {
              onSecondaryAction();
              onClose();
            }}
            className="min-h-[44px] rounded-xl border border-[var(--accent-cyan)]/40 bg-[var(--accent-cyan-soft)] px-4 py-2 text-sm font-semibold text-[var(--accent-cyan)] transition-colors hover:opacity-90"
          >
            {secondaryActionLabel}
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold transition-transform active:scale-95 ${
            confirmVariant === 'danger'
              ? 'bg-[#DC2626] text-white hover:bg-[#B91C1C]'
              : 'bg-[var(--accent-emerald)] text-[#05110C] hover:opacity-95'
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
