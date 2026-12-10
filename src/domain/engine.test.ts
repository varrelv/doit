import { describe, it, expect } from 'vitest';
import {
  balance, monthSpending, monthIncome, safeToSpend, loanSummary, claimSummary, businessMonth, netWorth, liquidCash,
} from './engine';
import { toIDR, parseAmountID } from './money';
import { reduce } from '../state/reducer';
import { buildMockState } from '../data/mock';
import type { DataState, Transaction } from './types';

function empty(): DataState {
  const s = buildMockState();
  return {
    ...s,
    accounts: [
      { id: 'bank', name: 'Bank', institution: 'B', type: 'bank', scope: 'personal', currency: 'IDR', openingBalance: 10_000_000, color: '', active: true },
      { id: 'card', name: 'Card', institution: 'C', type: 'credit_card', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '', active: true },
      { id: 'biz', name: 'Biz', institution: 'B', type: 'bank', scope: 'business', currency: 'IDR', openingBalance: 0, color: '', active: true },
    ],
    transactions: [], plans: [], goals: [], bills: [], subscriptions: [], cards: [], installments: [], loans: [], loanRepayments: [],
    claims: [], reimbursementPayments: [], incomeRecords: [], invoices: [],
  };
}
let i = 0;
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `x${++i}`, date: '2026-12-05T10:00', kind: 'expense', amount: 100_000, currency: 'IDR', accountId: 'bank', description: '',
  status: 'completed', classification: 'personal', evidence: [], createdAt: '', updatedAt: '', version: 1, categoryId: 'dining', ...p,
});

describe('transactions', () => {
  it('transfers are neither spending nor income', () => {
    const s = empty();
    s.transactions = [tx({ kind: 'transfer', amount: 1_000_000, toAccountId: 'card' })];
    expect(monthSpending(s, '2026-12')).toBe(0);
    expect(monthIncome(s, '2026-12')).toBe(0);
    expect(balance(s, 'bank')).toBe(9_000_000);
  });
  it('card purchase + card payment count once', () => {
    const s = empty();
    s.transactions = [tx({ accountId: 'card', amount: 500_000 }), tx({ kind: 'cc_payment', amount: 500_000, toAccountId: 'card' })];
    expect(monthSpending(s, '2026-12')).toBe(500_000);
    expect(balance(s, 'card')).toBe(0);
    expect(balance(s, 'bank')).toBe(9_500_000);
  });
  it('refunds offset the original expense', () => {
    const s = empty();
    const o = tx({ amount: 249_000 });
    s.transactions = [o, tx({ kind: 'refund', amount: 249_000, links: { refundOf: o.id } })];
    expect(monthSpending(s, '2026-12')).toBe(0);
  });
  it('failed and pending transactions do not count', () => {
    const s = empty();
    s.transactions = [tx({ status: 'failed' }), tx({ status: 'cancelled' }), tx({ status: 'pending' })];
    expect(monthSpending(s, '2026-12')).toBe(0);
    expect(balance(s, 'bank')).toBe(10_000_000);
  });
  it('duplicate evidence does not create duplicate impact', () => {
    const s = empty();
    s.transactions = [tx({ evidence: [
      { id: 'e1', source: 'gmail', label: 'r', capturedAt: '' }, { id: 'e2', source: 'statement', label: 's', capturedAt: '' }] })];
    expect(monthSpending(s, '2026-12')).toBe(100_000);
  });
});

describe('business', () => {
  it('separates revenue/expenses, owner withdrawal is not income or expense', () => {
    const s = empty();
    s.transactions = [
      tx({ kind: 'business_revenue', accountId: 'biz', amount: 3_000_000 }),
      tx({ kind: 'business_expense', accountId: 'biz', amount: 1_200_000 }),
      tx({ kind: 'owner_withdrawal', accountId: 'biz', toAccountId: 'bank', amount: 1_000_000 }),
    ];
    const b = businessMonth(s, '2026-12');
    expect(b).toMatchObject({ revenue: 3_000_000, expenses: 1_200_000, profit: 1_800_000, withdrawals: 1_000_000 });
    expect(monthIncome(s, '2026-12')).toBe(0);
    expect(monthSpending(s, '2026-12')).toBe(0);
    expect(balance(s, 'bank')).toBe(11_000_000);
  });
});

describe('loans', () => {
  it('lending reduces cash without an expense; partial repayment updates outstanding; interest separated', () => {
    const s = empty();
    s.loans = [{ id: 'L', direction: 'lent', party: 'D', principal: 2_000_000, currency: 'IDR', date: '2026-11-01', dueDate: '2026-12-01', purpose: '', accountId: 'bank', arrangement: '', status: 'active', reminders: [] }];
    s.transactions = [tx({ kind: 'loan_out', amount: 2_000_000 }), tx({ kind: 'loan_repayment_received', amount: 1_100_000, principal: 1_000_000, interest: 100_000 })];
    s.loanRepayments = [{ id: 'r', loanId: 'L', date: '2026-12-05', principal: 1_000_000, interest: 100_000, accountId: 'bank', txId: '' }];
    expect(monthSpending(s, '2026-12')).toBe(0);
    expect(monthIncome(s, '2026-12')).toBe(100_000); // interest only
    const l = loanSummary(s, s.loans[0]);
    expect(l.outstanding).toBe(1_000_000);
    expect(l.status).toBe('overdue'); // past due, NOT settled
  });
  it('borrowing raises cash and liability, not income', () => {
    const s = empty();
    s.transactions = [tx({ kind: 'loan_in', amount: 5_000_000 })];
    expect(monthIncome(s, '2026-12')).toBe(0);
    expect(balance(s, 'bank')).toBe(15_000_000);
  });
});

describe('reimbursements', () => {
  it('marking reimbursable creates exactly one claim and no extra expense; partial payments; not income', () => {
    let s = empty();
    s.transactions = [tx({ id: 'W', amount: 1_000_000 })];
    s = reduce(s, { type: 'markReimbursable', txId: 'W', deadline: '2026-12-20', employer: 'PT X', purpose: 'Hotel' });
    s = reduce(s, { type: 'markReimbursable', txId: 'W', deadline: '2026-12-20', employer: 'PT X', purpose: 'Hotel' });
    expect(s.claims).toHaveLength(1);
    expect(s.transactions).toHaveLength(1);
    expect(monthSpending(s, '2026-12')).toBe(0); // excluded from personal spending
    const id = s.claims[0].id;
    s = reduce(s, { type: 'recordReimbursement', claimId: id, amount: 500_000, accountId: 'bank', date: '2026-12-10', opId: 'op1' });
    s = reduce(s, { type: 'recordReimbursement', claimId: id, amount: 500_000, accountId: 'bank', date: '2026-12-10', opId: 'op1' }); // retried
    s = reduce(s, { type: 'recordReimbursement', claimId: id, amount: 300_000, accountId: 'bank', date: '2026-12-11', opId: 'op2' });
    const c = claimSummary(s, s.claims[0]);
    expect(c.paid).toBe(800_000);
    expect(c.remaining).toBe(200_000);
    expect(c.status).toBe('partially_reimbursed');
    expect(monthIncome(s, '2026-12')).toBe(0);
    s = reduce(s, { type: 'recordReimbursement', claimId: id, amount: 200_000, accountId: 'bank', date: '2026-12-12', opId: 'op3' });
    expect(claimSummary(s, s.claims[0]).status).toBe('reimbursed');
  });
});

describe('safe-to-spend (mock data)', () => {
  const s = buildMockState();
  const x = safeToSpend(s);
  it('starts from liquid personal cash only', () => expect(x.cash).toBe(liquidCash(s)));
  it('equals cash minus listed commitments', () => expect(x.result).toBe(x.cash - x.lines.reduce((a, l) => a + l.total, 0)));
  it('excludes expected income, invoices, reimbursements and lent money', () => {
    const labels = x.excluded.filter((e) => e.amount > 0).map((e) => e.label);
    expect(labels).toEqual(expect.arrayContaining(['Expected income (salary, freelance)', 'Unpaid client invoices', 'Approved but unpaid reimbursements', 'Money you lent']));
  });
  it('does not subtract card-billed subscriptions separately (already in card debt)', () => {
    const ids = x.lines.flatMap((l) => l.items.map((i) => i.id));
    expect(ids).not.toContain('sub-netflix');
    expect(x.onCard.map((c) => c.id)).toContain('sub-netflix');
  });
  it('mock balances reproduce the intended targets', () => {
    expect(balance(s, 'bca')).toBe(25_348_500);
    expect(netWorth(s).net).toBeGreaterThan(0);
  });
});

describe('money', () => {
  it('converts FX with integer rounding', () => {
    expect(toIDR(4_850, 'SGD', '12480.50')).toBe(605_304); // 48.50 × 12480.50 = 605304.25
    expect(toIDR(1_000, 'USD', '16245.50')).toBe(162_455);
  });
  it('parses Indonesian amounts', () => {
    expect(parseAmountID('makan siang 75rb')).toBe(75_000);
    expect(parseAmountID('1,2jt')).toBe(1_200_000);
    expect(parseAmountID('Rp 1.250.000')).toBe(1_250_000);
    expect(parseAmountID('75 ribu')).toBe(75_000);
  });
});
