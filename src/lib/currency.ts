/**
 * INR currency formatting and integer paise conversion helpers.
 * All monetary amounts in state are integer paise (₹1 = 100 paise).
 */

const wholeInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const exactInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactInrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatPaise(paise: number, options?: { exact?: boolean; forceDecimals?: boolean }): string {
  if (!Number.isFinite(paise)) return '₹0';
  const rounded = Math.round(paise);
  const rupees = rounded / 100;
  if (options?.forceDecimals) {
    return exactInrFormatter.format(rupees);
  }
  if (options?.exact) {
    return rounded % 100 === 0 ? wholeInrFormatter.format(rupees) : exactInrFormatter.format(rupees);
  }
  return rounded % 100 === 0 ? wholeInrFormatter.format(rupees) : exactInrFormatter.format(rupees);
}

export function formatPaiseWhole(paise: number): string {
  if (!Number.isFinite(paise)) return '₹0';
  return wholeInrFormatter.format(Math.round(paise) / 100);
}

export function formatPaiseExact(paise: number): string {
  if (!Number.isFinite(paise)) return '₹0.00';
  return exactInrFormatter.format(Math.round(paise) / 100);
}

export function formatPaiseCompact(paise: number): string {
  if (!Number.isFinite(paise)) return '₹0';
  return compactInrFormatter.format(Math.round(paise) / 100);
}

export function paiseToRupeeNumber(paise: number): number {
  return Math.round(paise) / 100;
}

export function paiseToCsvRupeeString(paise: number): string {
  const rounded = Math.round(paise);
  if (rounded % 100 === 0) return String(rounded / 100);
  return (rounded / 100).toFixed(2);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

/**
 * Parses a user-entered rupee string (e.g. "1,250.50", "₹500", "500") into integer paise.
 * Returns null if invalid or non-finite.
 */
export function parseRupeeInputToPaise(raw: string): number | null {
  const cleaned = raw.trim().replace(/[₹,\s]/g, '');
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100);
}
