// Centralized financial engine. UI components must read numbers from here, never compute them.
import { sum, toIDR } from './money';
import type {
  Account, DataState, Transaction, PocketPlan, Loan, ReimbursementClaim, ClaimStatus, LoanStatus, TxKind,
} from './types';

// ---------- dates ----------
export const day = (iso: string) => iso.slice(0, 10);
export const monthKey = (iso: string) => iso.slice(0, 7);
export function addDays(iso: string, n: number): string {
  const d = new Date(day(iso) + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(day(b) + 'T00:00:00Z') - Date.parse(day(a) + 'T00:00:00Z')) / 86_400_000);
}
export function inRange(iso: string, from: string, to: string) {
  const d = day(iso);
  return d >= day(from) && d <= day(to);
}
export function prevMonth(key: string, n = 1): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - n, 1));
  return d.toISOString().slice(0, 7);
}

// ---------- transaction semantics ----------
const OUT: TxKind[] = ['expense', 'business_expense', 'loan_out', 'loan_repayment_paid'];
const IN: TxKind[] = ['income', 'business_revenue', 'refund', 'loan_in', 'loan_repayment_received', 'reimbursement_payment'];
const MOVE: TxKind[] = ['transfer', 'cc_payment', 'owner_withdrawal'];

/** Amount in IDR (foreign transactions carry a converted amount and rate). */
export const idrOf = (t: Transaction) => (t.currency === 'IDR' ? t.amount : t.idrAmount ?? 0);

/** Only completed transactions move balances. Pending is shown separately; failed/cancelled never count. */
export const counts = (t: Transaction) => t.status === 'completed' && !t.deletedAt;

export function accountDelta(t: Transaction, accountId: string): number {
  if (!counts(t)) return 0;
  const a = idrOf(t);
  if (t.kind === 'adjustment') return t.accountId === accountId ? a : 0; // adjustments may be signed
  if (MOVE.includes(t.kind)) {
    if (t.accountId === accountId) return -a;
    if (t.toAccountId === accountId) return a;
    return 0;
  }
  if (t.accountId !== accountId) return 0;
  if (OUT.includes(t.kind)) return -a;
  if (IN.includes(t.kind)) return a;
  return 0;
}

export function balance(s: DataState, accountId: string): number {
  const acc = s.accounts.find((a) => a.id === accountId);
  if (!acc) return 0;
  return sum([acc.openingBalance, ...s.transactions.map((t) => accountDelta(t, accountId))]);
}

export function pendingFor(s: DataState, accountId: string): number {
  return sum(s.transactions.filter((t) => t.status === 'pending' && t.accountId === accountId).map(idrOf));
}

const LIQUID: Account['type'][] = ['bank', 'cash', 'ewallet'];
export const isLiquid = (a: Account) => a.active && a.scope === 'personal' && LIQUID.includes(a.type) && !a.restricted;

export function liquidCash(s: DataState): number {
  return sum(s.accounts.filter(isLiquid).map((a) => balance(s, a.id)));
}

export function personalBalances(s: DataState) {
  const assets = s.accounts.filter((a) => a.active && a.scope === 'personal' && ['bank', 'cash', 'ewallet', 'savings'].includes(a.type));
  return sum(assets.map((a) => balance(s, a.id)));
}

// ---------- spending & income ----------
/** Personal discretionary-relevant spending: completed personal expenses minus refunds of them. Business & reimbursable excluded. */
export function isPersonalSpend(t: Transaction) {
  return t.kind === 'expense' && counts(t) && t.classification === 'personal';
}

export function spendingIn(s: DataState, from: string, to: string, filter?: (t: Transaction) => boolean): number {
  const byId = new Map(s.transactions.map((t) => [t.id, t]));
  const exp = s.transactions.filter((t) => isPersonalSpend(t) && inRange(t.date, from, to) && (!filter || filter(t)));
  const refunds = s.transactions.filter((t) => {
    if (t.kind !== 'refund' || !counts(t) || !inRange(t.date, from, to)) return false;
    const orig = t.links?.refundOf ? byId.get(t.links.refundOf) : undefined;
    return !!orig && isPersonalSpend(orig) && (!filter || filter(orig));
  });
  return sum(exp.map(idrOf)) - sum(refunds.map(idrOf));
}

export function monthRange(key: string): [string, string] {
  const [y, m] = key.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${key}-01`, `${key}-${String(last).padStart(2, '0')}`];
}

export function monthSpending(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  return spendingIn(s, a, b);
}

/** Personal income: salary, freelance and other income received; plus loan interest received. Never reimbursements, loans, transfers or owner withdrawals. */
export function monthIncome(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  const tx = s.transactions.filter((t) => counts(t) && inRange(t.date, a, b));
  return sum(tx.filter((t) => t.kind === 'income').map(idrOf)) + sum(tx.filter((t) => t.kind === 'loan_repayment_received').map((t) => t.interest ?? 0));
}

export function incomeBySource(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  const map = new Map<string, number>();
  for (const t of s.transactions) {
    if (t.kind !== 'income' || !counts(t) || !inRange(t.date, a, b)) continue;
    const k = t.links?.incomeSourceId ?? 'other';
    map.set(k, (map.get(k) ?? 0) + idrOf(t));
  }
  return map;
}

export function categoryBreakdown(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  return s.categories
    .map((c) => ({ category: c, amount: spendingIn(s, a, b, (t) => t.categoryId === c.id) }))
    .filter((x) => x.amount > 0)
    .sort((x, y) => y.amount - x.amount);
}

export function merchantBreakdown(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  const map = new Map<string, { amount: number; count: number }>();
  for (const t of s.transactions) {
    if (!isPersonalSpend(t) || !inRange(t.date, a, b) || !t.merchant) continue;
    const e = map.get(t.merchant) ?? { amount: 0, count: 0 };
    e.amount += idrOf(t); e.count += 1; map.set(t.merchant, e);
  }
  return [...map.entries()].map(([merchant, v]) => ({ merchant, ...v })).sort((a, b) => b.amount - a.amount);
}

// ---------- pocket plans ----------
export function planSpent(s: DataState, p: PocketPlan) {
  const cats = new Set(p.allocations.map((x) => x.categoryId));
  const rows = p.allocations.map((al) => ({
    categoryId: al.categoryId,
    allocated: al.amount,
    spent: spendingIn(s, p.start, p.end, (t) => t.categoryId === al.categoryId && (!p.strict || !!p.includeTxIds?.includes(t.id))),
  }));
  const extra = !p.strict && p.includeTxIds?.length
    ? spendingIn(s, p.start, p.end, (t) => p.includeTxIds!.includes(t.id) && !cats.has(t.categoryId ?? ''))
    : 0;
  const allocated = sum(rows.map((r) => r.allocated));
  const spent = sum(rows.map((r) => r.spent)) + extra;
  const pending = sum(s.transactions.filter((t) => t.status === 'pending' && t.kind === 'expense' && cats.has(t.categoryId ?? '') && inRange(t.date, p.start, p.end)).map(idrOf));
  return { rows, allocated, spent, remaining: allocated - spent, pending };
}

export const planActive = (s: DataState, p: PocketPlan) => inRange(s.today, p.start, p.end);

// ---------- loans ----------
export function loanSummary(s: DataState, l: Loan) {
  const reps = s.loanRepayments.filter((r) => r.loanId === l.id).sort((a, b) => a.date.localeCompare(b.date));
  const repaid = sum(reps.map((r) => r.principal));
  const interest = sum(reps.map((r) => r.interest));
  const outstanding = Math.max(0, l.principal - repaid);
  const dueIn = daysBetween(s.today, l.dueDate);
  // Status is derived from recorded repayments only. Passing a due date never settles a loan.
  let status: LoanStatus = l.status;
  if (!['written_off', 'cancelled', 'restructured'].includes(l.status)) {
    if (outstanding === 0) status = 'fully_repaid';
    else if (dueIn < 0) status = 'overdue';
    else if (repaid > 0) status = 'partially_repaid';
    else status = 'active';
  }
  const nextScheduled = l.schedule?.find((x) => x.date >= day(s.today));
  return { reps, repaid, interest, outstanding, dueIn, status, nextScheduled, progress: l.principal ? repaid / l.principal : 0 };
}

// ---------- reimbursements ----------
export function claimSummary(s: DataState, c: ReimbursementClaim) {
  const payments = s.reimbursementPayments.filter((p) => p.claimId === c.id);
  const paid = sum(payments.map((p) => p.amount));
  const remaining = Math.max(0, c.amount - paid);
  let status: ClaimStatus = c.status;
  if (!['rejected', 'cancelled'].includes(c.status)) {
    if (paid >= c.amount) status = 'reimbursed';
    else if (paid > 0) status = 'partially_reimbursed';
  }
  const deadlineIn = daysBetween(s.today, c.deadline);
  const overdue = status === 'to_submit' && deadlineIn < 0;
  return { payments, paid, remaining, status, deadlineIn, overdue };
}

export function reimbursementTotals(s: DataState) {
  const buckets: Record<string, { count: number; amount: number }> = {};
  const add = (k: string, amt: number) => { buckets[k] ??= { count: 0, amount: 0 }; buckets[k].count++; buckets[k].amount += amt; };
  for (const c of s.claims) {
    const x = claimSummary(s, c);
    if (x.overdue) add('overdue', x.remaining);
    add(x.status, x.status === 'reimbursed' ? x.paid : x.status === 'rejected' || x.status === 'cancelled' ? c.amount : x.remaining);
  }
  const receivable = sum(s.claims.map((c) => {
    const x = claimSummary(s, c);
    return ['rejected', 'cancelled'].includes(x.status) ? 0 : x.remaining;
  }));
  return { buckets, receivable };
}

// ---------- commitments & safe-to-spend ----------
export interface Commitment { id: string; label: string; amount: number; date: string; kind: string; note?: string; to?: string }

export function upcomingCommitments(s: DataState, until: string) {
  const from = s.today;
  const accById = new Map(s.accounts.map((a) => [a.id, a]));
  const isCard = (id: string) => accById.get(id)?.type === 'credit_card';
  const cash: Commitment[] = [];
  const onCard: Commitment[] = [];

  for (const b of s.bills) if (inRange(b.dueDate, from, until)) (isCard(b.accountId) ? onCard : cash).push({ id: b.id, label: b.name, amount: b.amount, date: b.dueDate, kind: 'bill', to: '/calendar' });
  for (const sub of s.subscriptions) {
    if (!inRange(sub.nextDate, from, until)) continue;
    const idr = sub.currency === 'IDR' ? sub.amount : idrFromRate(s, sub.amount, sub.currency);
    (isCard(sub.accountId) ? onCard : cash).push({ id: sub.id, label: sub.name, amount: idr, date: sub.nextDate, kind: 'subscription', to: '/subscriptions' });
  }
  const cards: Commitment[] = [];
  for (const c of s.cards) {
    const due = c.statementBalance - c.paidThisCycle;
    if (due > 0 && inRange(c.dueDate, from, until)) cards.push({ id: c.id, label: `${accById.get(c.accountId)?.name ?? 'Card'} statement`, amount: due, date: c.dueDate, kind: 'card', note: `Statement ${fmtShort(c.statementDate)}`, to: '/cards' });
  }
  const inst: Commitment[] = [];
  for (const i of s.installments) {
    if (i.paidMonths >= i.totalMonths || !inRange(i.nextDate, from, until)) continue;
    (i.paysFrom === 'card' ? onCard : inst).push({ id: i.id, label: `${i.name} (${i.paidMonths + 1}/${i.totalMonths})`, amount: i.monthly, date: i.nextDate, kind: 'installment', to: '/cards' });
  }
  const loans: Commitment[] = [];
  for (const l of s.loans) {
    if (l.direction !== 'borrowed') continue;
    const sm = loanSummary(s, l);
    if (sm.outstanding === 0) continue;
    for (const x of l.schedule ?? []) if (inRange(x.date, from, until)) loans.push({ id: `${l.id}-${x.date}`, label: `Repay ${l.party}`, amount: Math.min(x.amount, sm.outstanding), date: x.date, kind: 'loan', to: `/loans/${l.id}` });
  }
  const savings: Commitment[] = s.goals
    .filter((g) => g.saved < g.target && g.monthly > g.contributedThisCycle)
    .map((g) => ({ id: g.id, label: `${g.name} (set aside)`, amount: g.monthly - g.contributedThisCycle, date: until, kind: 'savings', to: '/goals' }));
  const essentials: Commitment[] = s.plans
    .filter((p) => p.essential && planActive(s, p))
    .map((p) => { const x = planSpent(s, p); return { id: p.id, label: `${p.name} (remaining)`, amount: Math.max(0, x.remaining), date: p.end, kind: 'essential', to: `/plans/${p.id}` }; })
    .filter((x) => x.amount > 0);
  return { bills: cash, cards, inst, loans, savings, essentials, onCard };
}

export function idrFromRate(s: DataState, minor: number, currency: string) {
  const r = s.rates.find((x) => x.currency === currency);
  if (!r) return 0;
  return toIDR(minor, r.currency, r.idrPerUnit);
}

export function safeToSpend(s: DataState) {
  const cash = liquidCash(s);
  const until = addDays(s.payday, -1);
  const c = upcomingCommitments(s, until);
  const lines = [
    { key: 'bills', label: 'Bills & subscriptions from cash', items: c.bills },
    { key: 'cards', label: 'Credit card amounts due', items: c.cards },
    { key: 'inst', label: 'Instalments & PayLater from cash', items: c.inst },
    { key: 'loans', label: 'Loan repayments I owe', items: c.loans },
    { key: 'savings', label: 'Savings still to set aside', items: c.savings },
    { key: 'essentials', label: 'Essentials still reserved', items: c.essentials },
  ].map((l) => ({ ...l, total: sum(l.items.map((i) => i.amount)) }));
  const committed = sum(lines.map((l) => l.total));
  const result = cash - committed;
  const daysLeft = Math.max(1, daysBetween(s.today, s.payday));
  const perDay = Math.floor(Math.max(0, result) / daysLeft);

  const lent = sum(s.loans.filter((l) => l.direction === 'lent').map((l) => loanSummary(s, l).outstanding));
  const expected = sum(s.incomeRecords.filter((r) => ['expected', 'invoiced', 'partially_received', 'overdue'].includes(r.status)).map((r) => r.expected - r.received));
  const invoices = sum(s.invoices.filter((i) => i.status !== 'paid' && i.status !== 'draft').map((i) => i.amount - i.paid));
  const reimb = reimbursementTotals(s);
  const pendingClaims = sum(['to_submit', 'submitted', 'under_review'].map((k) => reimb.buckets[k]?.amount ?? 0));
  const approved = sum(['approved', 'partially_reimbursed'].map((k) => reimb.buckets[k]?.amount ?? 0));
  const restricted = sum(s.accounts.filter((a) => a.active && a.scope === 'personal' && (a.restricted || a.type === 'savings')).map((a) => balance(s, a.id)));
  const business = sum(s.accounts.filter((a) => a.active && a.scope === 'business').map((a) => balance(s, a.id)));
  const excluded = [
    { label: 'Expected income (salary, freelance)', amount: expected, why: 'Not in your accounts yet' },
    { label: 'Unpaid client invoices', amount: invoices, why: 'Receivable, not cash' },
    { label: 'Reimbursements not yet submitted or under review', amount: pendingClaims, why: 'Your employer has not paid' },
    { label: 'Approved but unpaid reimbursements', amount: approved, why: 'Approval is not cash' },
    { label: 'Money you lent', amount: lent, why: 'Expected repayments are not cash' },
    { label: 'Business account cash', amount: business, why: 'Kept separate from personal money' },
    { label: 'Savings & restricted balances', amount: restricted, why: 'Set aside on purpose' },
  ];
  return { cash, lines, committed, result, perDay, daysLeft, until, excluded, onCard: c.onCard };
}

// ---------- side business ----------
export function businessMonth(s: DataState, key: string) {
  const [a, b] = monthRange(key);
  const tx = s.transactions.filter((t) => counts(t) && inRange(t.date, a, b));
  const revenue = sum(tx.filter((t) => t.kind === 'business_revenue').map(idrOf));
  const expenses = sum(tx.filter((t) => t.kind === 'business_expense').map(idrOf));
  const withdrawals = sum(tx.filter((t) => t.kind === 'owner_withdrawal').map(idrOf));
  return { revenue, expenses, profit: revenue - expenses, withdrawals };
}

export function receivablesInvoices(s: DataState) {
  return sum(s.invoices.filter((i) => i.status !== 'paid' && i.status !== 'draft').map((i) => i.amount - i.paid));
}

// ---------- net worth ----------
export function netWorth(s: DataState) {
  const assets = s.accounts.filter((a) => a.active && !['credit_card', 'liability'].includes(a.type));
  const actual = assets.filter((a) => !a.estimated);
  const estimated = assets.filter((a) => a.estimated);
  // Card and PayLater debt come from account balances (instalment purchases are already inside them).
  const cardDebt = -sum(s.accounts.filter((a) => a.type === 'credit_card' || a.type === 'liability').map((a) => Math.min(0, balance(s, a.id))));
  const owed = sum(s.loans.filter((l) => l.direction === 'borrowed').map((l) => loanSummary(s, l).outstanding));
  const lent = sum(s.loans.filter((l) => l.direction === 'lent' && !['written_off', 'cancelled'].includes(l.status)).map((l) => loanSummary(s, l).outstanding));
  // Only financing that is not tracked as an account balance is added separately, so nothing is counted twice.
  const unbilled = sum(s.installments.filter((i) => !i.accountId).map((i) => (i.totalMonths - i.paidMonths) * i.monthly));
  const reimb = reimbursementTotals(s).receivable;
  const assetTotal = sum(assets.map((a) => balance(s, a.id)));
  const liabilityTotal = cardDebt + owed + unbilled;
  return {
    actual: sum(actual.map((a) => balance(s, a.id))),
    estimated: sum(estimated.map((a) => balance(s, a.id))),
    receivables: lent + reimb,
    lent, reimb, cardDebt, owed, unbilled,
    assetTotal, liabilityTotal,
    net: assetTotal + lent + reimb - liabilityTotal,
  };
}

// ---------- insights (template-based, traceable) ----------
export function monthlySeries(s: DataState, months = 6) {
  const cur = monthKey(s.today);
  const out = [] as { key: string; income: number; spending: number; business: number }[];
  for (let i = months - 1; i >= 0; i--) {
    const k = prevMonth(cur, i);
    out.push({ key: k, income: monthIncome(s, k), spending: monthSpending(s, k), business: businessMonth(s, k).profit });
  }
  return out;
}

export interface Insight { id: string; title: string; body: string; basis: string; tone: 'neutral' | 'good' | 'watch'; to?: string }

export function insights(s: DataState): Insight[] {
  const cur = monthKey(s.today);
  const out: Insight[] = [];
  const dom = Number(s.today.slice(8, 10));
  // Unusual category spend: month-to-date vs same-day pace of previous 3 months
  for (const c of s.categories) {
    const now = spendingIn(s, `${cur}-01`, s.today, (t) => t.categoryId === c.id);
    const prev = [1, 2, 3].map((n) => {
      const k = prevMonth(cur, n);
      return spendingIn(s, `${k}-01`, `${k}-${String(dom).padStart(2, '0')}`, (t) => t.categoryId === c.id);
    });
    const avg = Math.round(sum(prev) / 3);
    if (avg > 100_000 && now > avg * 1.5) {
      out.push({ id: `unusual-${c.id}`, tone: 'watch', title: `${c.name} is running ahead`, to: '/insights',
        body: `${fmt(now)} by day ${dom}, against a usual ${fmt(avg)} by this point.`,
        basis: `Sum of completed personal ${c.name} expenses 1–${dom} ${cur} vs mean of the same days in the 3 previous months (${prev.map(fmt).join(', ')}).` });
    }
  }
  const last = prevMonth(cur);
  const inc = monthIncome(s, last), sp = monthSpending(s, last);
  if (inc > 0) {
    const rate = Math.round(((inc - sp) / inc) * 100);
    out.push({ id: 'savings-rate', tone: rate >= 20 ? 'good' : 'neutral', title: `You kept ${rate}% of ${monthName(last)} income`, to: '/insights',
      body: `Income ${fmt(inc)}, personal spending ${fmt(sp)}.`, basis: `(income − personal spending) ÷ income for ${monthName(last)}. Transfers, loans and reimbursements excluded.` });
  }
  const r = reimbursementTotals(s);
  if (r.receivable > 0) out.push({ id: 'reimb', tone: 'neutral', title: `${fmt(r.receivable)} owed to you by work`, to: '/reimbursements',
    body: `${(r.buckets.to_submit?.count ?? 0)} claim to submit, ${(r.buckets.approved?.count ?? 0)} approved and unpaid.`, basis: 'Sum of claim amounts minus recorded reimbursement payments, excluding rejected/cancelled.' });
  const subs = s.subscriptions.filter((x) => x.previousAmount && x.amount > x.previousAmount);
  for (const x of subs) out.push({ id: `price-${x.id}`, tone: 'watch', title: `${x.name} price went up`, to: '/subscriptions',
    body: `${fmt(x.previousAmount!)} → ${fmt(x.amount)} per ${x.frequency === 'monthly' ? 'month' : 'year'}.`, basis: 'Compared the last two charges detected for this subscription.' });
  return out;
}

export function forecastToPayday(s: DataState) {
  const sts = safeToSpend(s);
  const cur = monthKey(s.today);
  const prevs = [1, 2, 3].map((n) => monthSpending(s, prevMonth(cur, n)));
  const avgDaily = Math.round(sum(prevs) / 3 / 30);
  const projectedSpend = avgDaily * sts.daysLeft;
  return { avgDaily, projectedSpend, endCash: sts.cash - sts.committed - projectedSpend, basis: 'Liquid cash − commitments before payday − average daily personal spending of the last 3 months × days left. Expected salary is not included.' };
}

// ---------- calendar ----------
export interface CalEvent { date: string; label: string; amount?: number; type: 'income' | 'expected' | 'bill' | 'card' | 'subscription' | 'installment' | 'loan_out' | 'loan_in' | 'reimb' | 'invoice' | 'goal' | 'wish' | 'travel'; actual: boolean; to: string }

export function calendarEvents(s: DataState): CalEvent[] {
  const ev: CalEvent[] = [];
  for (const r of s.incomeRecords) ev.push({ date: r.dueDate, label: r.label, amount: r.expected, type: r.status === 'received' ? 'income' : 'expected', actual: r.status === 'received', to: '/income' });
  for (const b of s.bills) ev.push({ date: b.dueDate, label: b.name, amount: b.amount, type: 'bill', actual: false, to: '/calendar' });
  for (const c of s.cards) ev.push({ date: c.dueDate, label: `${s.accounts.find((a) => a.id === c.accountId)?.name} due`, amount: c.statementBalance - c.paidThisCycle, type: 'card', actual: false, to: '/cards' });
  for (const x of s.subscriptions) ev.push({ date: x.nextDate, label: x.name, amount: x.currency === 'IDR' ? x.amount : idrFromRate(s, x.amount, x.currency), type: 'subscription', actual: false, to: '/subscriptions' });
  for (const i of s.installments) if (i.paidMonths < i.totalMonths) ev.push({ date: i.nextDate, label: `${i.name} instalment`, amount: i.monthly, type: 'installment', actual: false, to: '/cards' });
  for (const l of s.loans) {
    const sm = loanSummary(s, l);
    if (sm.outstanding === 0) continue;
    for (const x of l.schedule ?? []) if (x.date >= s.today) ev.push({ date: x.date, label: l.direction === 'lent' ? `${l.party} repays (expected)` : `Repay ${l.party}`, amount: x.amount, type: l.direction === 'lent' ? 'loan_in' : 'loan_out', actual: false, to: `/loans/${l.id}` });
    if (!l.schedule) ev.push({ date: l.dueDate, label: l.direction === 'lent' ? `${l.party} due to repay` : `Repay ${l.party}`, amount: sm.outstanding, type: l.direction === 'lent' ? 'loan_in' : 'loan_out', actual: false, to: `/loans/${l.id}` });
  }
  for (const c of s.claims) {
    const x = claimSummary(s, c);
    if (x.status === 'to_submit') ev.push({ date: c.deadline, label: `Submit claim: ${c.purpose}`, amount: c.amount, type: 'reimb', actual: false, to: `/reimbursements/${c.id}` });
    if (['submitted', 'approved', 'under_review', 'partially_reimbursed'].includes(x.status)) ev.push({ date: addDays(c.history[c.history.length - 1].at, 14), label: `Follow up: ${c.purpose}`, amount: x.remaining, type: 'reimb', actual: false, to: `/reimbursements/${c.id}` });
  }
  for (const i of s.invoices) if (i.status !== 'paid') ev.push({ date: i.due, label: `Invoice ${i.number} due`, amount: i.amount - i.paid, type: 'invoice', actual: false, to: '/business' });
  for (const g of s.goals) ev.push({ date: g.targetDate, label: `${g.name} target`, amount: g.target, type: 'goal', actual: false, to: '/goals' });
  for (const w of s.wishlist) if (w.status !== 'purchased') ev.push({ date: w.desiredDate, label: w.name, amount: w.price, type: 'wish', actual: false, to: '/wishlist' });
  for (const t of s.trips) ev.push({ date: t.start, label: `${t.name} begins`, type: 'travel', actual: false, to: '/travel' });
  for (const t of s.transactions) if (t.kind === 'income' && counts(t)) ev.push({ date: day(t.date), label: t.description, amount: idrOf(t), type: 'income', actual: true, to: `/activity/${t.id}` });
  return ev.sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- small format helpers used in insight text ----------
function monthName(key: string) { return new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' }); }
function fmt(n: number) { return `Rp ${new Intl.NumberFormat('id-ID').format(n)}`; }
function fmtShort(iso: string) { return new Date(day(iso) + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }); }
