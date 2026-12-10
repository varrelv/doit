import type { Currency } from './types';

// Integer minor-unit money helpers. No floating-point arithmetic on stored amounts.
export const EXPONENT: Record<Currency, number> = { IDR: 0, USD: 2, SGD: 2, JPY: 0 };

export function assertMinor(n: number): number {
  if (!Number.isSafeInteger(n)) throw new Error(`Not an integer minor-unit amount: ${n}`);
  return n;
}

export function sum(values: number[]): number {
  let t = 0;
  for (const v of values) t = assertMinor(t + assertMinor(v));
  return t;
}

/**
 * Convert a foreign minor amount to IDR using a decimal-string rate (IDR per 1 major unit).
 * Uses BigInt scaled arithmetic and rounds half-to-even exactly once.
 */
export function toIDR(amountMinor: number, currency: Currency, idrPerUnit: string): number {
  assertMinor(amountMinor);
  if (currency === 'IDR') return amountMinor;
  const [int, frac = ''] = idrPerUnit.split('.');
  const scale = frac.length;
  const rateScaled = BigInt(int + frac); // rate * 10^scale
  const denom = 10n ** BigInt(scale + EXPONENT[currency]);
  const num = BigInt(amountMinor) * rateScaled;
  const neg = num < 0n;
  const abs = neg ? -num : num;
  let q = abs / denom;
  const r = abs % denom;
  if (r * 2n > denom || (r * 2n === denom && q % 2n === 1n)) q += 1n;
  return Number(neg ? -q : q);
}

const idr = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/** "Rp 1.250.000" */
export function fmtIDR(n: number, opts: { sign?: boolean; compact?: boolean } = {}): string {
  const neg = n < 0;
  const abs = Math.abs(n);
  let body: string;
  if (opts.compact && abs >= 1_000_000) {
    const v = abs / 1_000_000;
    body = `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: v >= 100 ? 0 : 1 }).format(v)} jt`;
  } else if (opts.compact && abs >= 1_000) {
    body = `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(abs / 1000)} rb`;
  } else body = idr.format(abs);
  const sign = neg ? '−' : opts.sign && n > 0 ? '+' : '';
  return `${sign}Rp ${body}`;
}

export function fmtMoney(n: number, currency: Currency): string {
  if (currency === 'IDR') return fmtIDR(n);
  const e = EXPONENT[currency];
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency, minimumFractionDigits: e, maximumFractionDigits: e }).format(n / 10 ** e);
}

/**
 * Parse Indonesian amount expressions: "75rb", "75 ribu", "1,2jt", "1.250.000", "Rp 50.000", "2 juta".
 * Returns whole rupiah or null.
 */
export function parseAmountID(input: string): number | null {
  const s = input.toLowerCase().replace(/rp\.?\s*/g, '').trim();
  // No bare "m": in Indonesian it can mean juta or miliar, so it is ambiguous.
  const m = s.match(/(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta)?\b/);
  if (!m) return null;
  let num = m[1];
  const unit = m[2];
  let mult = 1;
  if (unit === 'rb' || unit === 'ribu' || unit === 'k') mult = 1000;
  if (unit === 'jt' || unit === 'juta') mult = 1_000_000;
  if (mult > 1) {
    // "1,2jt" or "1.5jt" -> decimal
    const [i, f = ''] = num.replace('.', ',').split(',');
    const scaled = BigInt(i + f) * BigInt(mult);
    return Number(scaled / 10n ** BigInt(f.length));
  }
  // thousands separators: 1.250.000 or 1,250,000
  num = num.replace(/[.,](?=\d{3}(\D|$))/g, '');
  if (/[.,]/.test(num)) num = num.split(/[.,]/)[0];
  const v = Number(num);
  return Number.isSafeInteger(v) ? v : null;
}
