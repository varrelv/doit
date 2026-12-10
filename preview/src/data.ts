// The preview reads doit's real engine and sample data (../src), unchanged. Nothing here re-implements a calculation.
import { buildMockState } from '@doit/data/mock';
import * as E from '@doit/domain/engine';
import { fmtIDR } from '@doit/domain/money';
import type { Transaction } from '@doit/domain/types';

export const s = buildMockState();
export { E };

export const idr = (n: number, o?: { sign?: boolean; compact?: boolean }) => fmtIDR(n, o);

const cat = new Map(s.categories.map((c) => [c.id, c]));
const acc = new Map(s.accounts.map((a) => [a.id, a]));
export const catOf = (id?: string) => (id ? cat.get(id) : undefined);
export const accName = (id?: string) => (id ? acc.get(id)?.name ?? '' : '');

const IN_KINDS = new Set(['income', 'business_revenue', 'refund', 'loan_in', 'loan_repayment_received', 'reimbursement_payment']);
const MOVE_KINDS = new Set(['transfer', 'cc_payment', 'owner_withdrawal']);

/** How a row reads: money in, money out, or moved between own accounts. */
export function direction(t: Transaction): 'in' | 'out' | 'move' {
  if (MOVE_KINDS.has(t.kind)) return 'move';
  return IN_KINDS.has(t.kind) ? 'in' : 'out';
}

const KIND_ICON: Record<string, string> = {
  income: 'dn', business_revenue: 'store', refund: 'undo', loan_in: 'users', loan_out: 'users', loan_repayment_received: 'users',
  loan_repayment_paid: 'users', reimbursement_payment: 'briefcase', transfer: 'swap', cc_payment: 'card', owner_withdrawal: 'swap', business_expense: 'store', adjustment: 'edit',
};
export function iconFor(t: Transaction) {
  return catOf(t.categoryId)?.icon ?? KIND_ICON[t.kind] ?? 'receipt';
}
export function tintFor(t: Transaction) {
  return catOf(t.categoryId)?.color ?? (direction(t) === 'in' ? '#2b6a4d' : '#7a7d74');
}

export const recent = s.transactions
  .filter((t) => !t.deletedAt && t.status !== 'failed' && t.status !== 'cancelled')
  .sort((a, b) => b.date.localeCompare(a.date))
  .slice(0, 70);

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' });
export function dayLabel(iso: string) {
  const d = E.daysBetween(iso.slice(0, 10), s.today);
  if (d === 0) return 'Today';
  if (d === 1) return 'Yesterday';
  return dayFmt.format(new Date(`${iso.slice(0, 10)}T12:00:00+07:00`));
}
export const shortDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(`${iso.slice(0, 10)}T12:00:00+07:00`)).replace('Sept', 'Sep');
export const time = (iso: string) => (iso.length > 10 ? iso.slice(11, 16) : '');

export const currentBalance = E.personalBalances(s);
export const balanceAccounts = s.accounts.filter((a) => a.active && a.scope === 'personal' && ['bank', 'cash', 'ewallet', 'savings'].includes(a.type));
