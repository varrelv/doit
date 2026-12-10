// Pure state transitions. Every mutation is auditable and idempotent by operation id where money moves.
import type {
  DataState, Transaction, ClaimStatus, Loan, PocketPlan, WishlistItem, WishStatus, Account, TxKind, Classification, Evidence,
} from '../domain/types';
import { balance } from '../domain/engine';
import { fmtIDR } from '../domain/money';

export type Action =
  | { type: 'reset'; state: DataState }
  | { type: 'addTx'; opId: string; tx: Omit<Transaction, 'createdAt' | 'updatedAt' | 'version'> }
  | { type: 'updateTx'; id: string; patch: Partial<Transaction> }
  | { type: 'deleteTx'; id: string }
  | { type: 'restoreTx'; id: string }
  | { type: 'markReimbursable'; txId: string; deadline: string; employer: string; purpose: string; project?: string }
  | { type: 'setClassification'; txId: string; classification: Classification }
  | { type: 'setClaimStatus'; claimId: string; status: ClaimStatus; note?: string; reference?: string }
  | { type: 'recordReimbursement'; opId: string; claimId?: string; amount: number; accountId: string; date: string; reference?: string }
  | { type: 'linkReimbursement'; paymentId: string; claimId: string }
  | { type: 'recordLoanRepayment'; opId: string; loanId: string; principal: number; interest: number; accountId: string; date: string; note?: string }
  | { type: 'addLoan'; opId: string; loan: Loan }
  | { type: 'setLoanStatus'; loanId: string; status: Loan['status'] }
  | { type: 'flex'; planId: string; from: string; to: string; amount: number }
  | { type: 'addPlan'; plan: PocketPlan }
  | { type: 'setAllocations'; planId: string; allocations: PocketPlan['allocations'] }
  | { type: 'addWish'; item: WishlistItem }
  | { type: 'wishStatus'; id: string; status: WishStatus }
  | { type: 'wishSave'; id: string; amount: number }
  | { type: 'goalContribute'; opId: string; goalId: string; amount: number; fromAccount: string }
  | { type: 'inbox'; id: string; action: 'add' | 'link' | 'dismiss' | 'restore'; accountId?: string; categoryId?: string }
  | { type: 'gmail'; connected: boolean }
  | { type: 'statementParse' }
  | { type: 'statementDecision'; lineId: string; decision: 'accept' | 'skip' }
  | { type: 'statementConfirm' }
  | { type: 'revokeDevice'; id: string }
  | { type: 'resolveConflict'; id: string; keep: 'local' | 'remote' }
  | { type: 'adjustBalance'; accountId: string; target: number; note: string }
  | { type: 'addAccount'; account: Account }
  | { type: 'toggleTrip'; id: string }
  | { type: 'syncNow' }
  | { type: 'payCard'; opId: string; cardId: string; amount: number; fromAccount: string }
  | { type: 'receiveIncome'; opId: string; recordId: string; amount: number; accountId: string; date: string }
  | { type: 'invoicePayment'; opId: string; invoiceId: string; amount: number; date: string }
  | { type: 'bizTx'; opId: string; kind: 'business_revenue' | 'business_expense' | 'owner_withdrawal'; amount: number; description: string; categoryId?: string; date: string };

const now = (s: DataState) => `${s.today}T${new Date().toTimeString().slice(0, 5)}`;
let seq = 0;
export const uid = (p: string) => `${p}-${Date.now().toString(36)}-${(++seq).toString(36)}`;

function audit(s: DataState, text: string): DataState {
  return { ...s, audit: [{ id: uid('a'), at: now(s), text }, ...s.audit], outbox: s.outbox + 1 };
}
function seen(s: DataState, opId: string) { return s.opIds.includes(opId); }
function mkTx(s: DataState, t: Partial<Transaction> & { kind: TxKind; amount: number; accountId: string; description: string }, evidence?: Evidence[]): Transaction {
  return {
    id: uid('t'), date: now(s), currency: 'IDR', status: 'completed', classification: 'personal', evidence: evidence ?? [{ id: uid('ev'), source: 'manual', label: 'Entered manually', capturedAt: now(s) }],
    createdAt: now(s), updatedAt: now(s), version: 1, ...t,
  } as Transaction;
}

export function reduce(s: DataState, a: Action): DataState {
  switch (a.type) {
    case 'reset': return a.state;
    case 'addTx': {
      if (seen(s, a.opId)) return s;
      const tx: Transaction = { ...a.tx, createdAt: now(s), updatedAt: now(s), version: 1 };
      return audit({ ...s, transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId] }, `Added ${tx.description || tx.merchant} ${fmtIDR(tx.amount)}`);
    }
    case 'updateTx':
      return audit({ ...s, transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, ...a.patch, updatedAt: now(s), version: t.version + 1 } : t)) }, `Edited transaction`);
    case 'deleteTx':
      return audit({ ...s, transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, deletedAt: now(s), version: t.version + 1 } : t)) }, `Deleted transaction (tombstone kept for sync)`);
    case 'restoreTx':
      return audit({ ...s, transactions: s.transactions.map((t) => (t.id === a.id ? { ...t, deletedAt: undefined, version: t.version + 1 } : t)) }, `Restored transaction`);
    case 'setClassification':
      return audit({ ...s, transactions: s.transactions.map((t) => (t.id === a.txId ? { ...t, classification: a.classification, version: t.version + 1 } : t)) }, `Reclassified expense as ${a.classification.replace(/_/g, ' ')}`);
    case 'markReimbursable': {
      const tx = s.transactions.find((t) => t.id === a.txId);
      if (!tx) return s;
      if (s.claims.some((c) => c.txId === a.txId && c.status !== 'cancelled')) return s; // one claim per expense
      const claimId = uid('cl');
      const claim = {
        id: claimId, txId: tx.id, employer: a.employer, category: 'Work expense', purpose: a.purpose, project: a.project, amount: tx.amount,
        expenseDate: tx.date.slice(0, 10), deadline: a.deadline, status: 'to_submit' as const, history: [{ status: 'to_submit' as const, at: s.today }],
        reminders: ['3 days before deadline', 'On deadline', 'When overdue'], hasReceipt: tx.evidence.some((e) => e.source !== 'manual'),
      };
      return audit({
        ...s, claims: [claim, ...s.claims],
        transactions: s.transactions.map((t) => (t.id === tx.id ? { ...t, classification: 'work_reimbursable', categoryId: 'work', links: { ...t.links, claimId }, version: t.version + 1 } : t)),
      }, `Marked "${tx.description}" reimbursable; claim created`);
    }
    case 'setClaimStatus':
      return audit({ ...s, claims: s.claims.map((c) => (c.id === a.claimId ? { ...c, status: a.status, reference: a.reference ?? c.reference, history: [...c.history, { status: a.status, at: s.today, note: a.note }] } : c)) }, `Claim status → ${a.status.replace(/_/g, ' ')}`);
    case 'recordReimbursement': {
      if (seen(s, a.opId)) return s;
      const tx = mkTx(s, { kind: 'reimbursement_payment', amount: a.amount, accountId: a.accountId, date: `${a.date}T10:00`, description: 'Reimbursement received', merchant: s.claims.find((c) => c.id === a.claimId)?.employer, links: { claimId: a.claimId } });
      const pay = { id: uid('rp'), claimId: a.claimId, amount: a.amount, date: a.date, accountId: a.accountId, reference: a.reference, txId: tx.id };
      return audit({ ...s, transactions: [tx, ...s.transactions], reimbursementPayments: [...s.reimbursementPayments, pay], opIds: [...s.opIds, a.opId] }, `Recorded reimbursement ${fmtIDR(a.amount)}${a.claimId ? '' : ' (unmatched)'}`);
    }
    case 'linkReimbursement':
      return audit({ ...s, reimbursementPayments: s.reimbursementPayments.map((p) => (p.id === a.paymentId ? { ...p, claimId: a.claimId } : p)) }, 'Linked reimbursement payment to claim');
    case 'recordLoanRepayment': {
      if (seen(s, a.opId)) return s;
      const loan = s.loans.find((l) => l.id === a.loanId)!;
      const kind: TxKind = loan.direction === 'lent' ? 'loan_repayment_received' : 'loan_repayment_paid';
      const tx = mkTx(s, { kind, amount: a.principal + a.interest, principal: a.principal, interest: a.interest, accountId: a.accountId, date: `${a.date}T12:00`, description: loan.direction === 'lent' ? `${loan.party} repayment` : `Repay ${loan.party}`, merchant: loan.party, links: { loanId: loan.id } });
      return audit({ ...s, transactions: [tx, ...s.transactions], loanRepayments: [...s.loanRepayments, { id: uid('lr'), loanId: loan.id, date: a.date, principal: a.principal, interest: a.interest, accountId: a.accountId, txId: tx.id, note: a.note }], opIds: [...s.opIds, a.opId] },
        `Recorded repayment ${fmtIDR(a.principal + a.interest)} for loan with ${loan.party}`);
    }
    case 'addLoan': {
      if (seen(s, a.opId)) return s;
      const l = a.loan;
      const tx = mkTx(s, { kind: l.direction === 'lent' ? 'loan_out' : 'loan_in', amount: l.principal, accountId: l.accountId, date: `${l.date}T12:00`, description: l.direction === 'lent' ? `Lent to ${l.party}` : `Borrowed from ${l.party}`, merchant: l.party, links: { loanId: l.id } });
      return audit({ ...s, loans: [l, ...s.loans], transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId] }, `${l.direction === 'lent' ? 'Lent' : 'Borrowed'} ${fmtIDR(l.principal)} — ${l.party}`);
    }
    case 'setLoanStatus':
      return audit({ ...s, loans: s.loans.map((l) => (l.id === a.loanId ? { ...l, status: a.status } : l)) }, `Loan marked ${a.status.replace(/_/g, ' ')}`);
    case 'flex': {
      const plans = s.plans.map((p) => {
        if (p.id !== a.planId) return p;
        const has = p.allocations.some((x) => x.categoryId === a.to);
        const allocations = p.allocations.map((x) => x.categoryId === a.from ? { ...x, amount: x.amount - a.amount } : x.categoryId === a.to ? { ...x, amount: x.amount + a.amount } : x);
        return { ...p, allocations: has ? allocations : [...allocations, { categoryId: a.to, amount: a.amount }] };
      });
      return audit({ ...s, plans, flexMoves: [{ id: uid('fx'), planId: a.planId, from: a.from, to: a.to, amount: a.amount, at: now(s) }, ...s.flexMoves] }, `Flex: moved ${fmtIDR(a.amount)} between categories`);
    }
    case 'addPlan': return audit({ ...s, plans: [a.plan, ...s.plans] }, `Created plan "${a.plan.name}"`);
    case 'setAllocations': return audit({ ...s, plans: s.plans.map((p) => (p.id === a.planId ? { ...p, allocations: a.allocations } : p)) }, 'Applied budget suggestion');
    case 'addWish': return audit({ ...s, wishlist: [a.item, ...s.wishlist] }, `Added "${a.item.name}" to wishlist`);
    case 'wishStatus': return audit({ ...s, wishlist: s.wishlist.map((w) => (w.id === a.id ? { ...w, status: a.status } : w)) }, `Wishlist status → ${a.status}`);
    case 'wishSave': return audit({ ...s, wishlist: s.wishlist.map((w) => (w.id === a.id ? { ...w, saved: Math.min(w.price, w.saved + a.amount), status: w.saved + a.amount >= w.price ? 'ready' : w.status === 'considering' ? 'saving' : w.status } : w)) }, `Set aside ${fmtIDR(a.amount)} for wishlist`);
    case 'goalContribute': {
      if (seen(s, a.opId)) return s;
      const g = s.goals.find((x) => x.id === a.goalId)!;
      const tx = mkTx(s, { kind: 'transfer', amount: a.amount, accountId: a.fromAccount, toAccountId: g.accountId ?? 'savings', description: `Savings: ${g.name}` });
      return audit({ ...s, transactions: [tx, ...s.transactions], goals: s.goals.map((x) => (x.id === g.id ? { ...x, saved: x.saved + a.amount, contributedThisCycle: x.contributedThisCycle + a.amount } : x)), opIds: [...s.opIds, a.opId] }, `Moved ${fmtIDR(a.amount)} to ${g.name}`);
    }
    case 'inbox': {
      const item = s.inbox.find((i) => i.id === a.id)!;
      let next: DataState = { ...s, inbox: s.inbox.map((i) => (i.id === a.id ? { ...i, state: a.action === 'add' ? 'added' : a.action === 'link' ? 'linked' : a.action === 'dismiss' ? 'dismissed' : 'new' } : i)) };
      const evd: Evidence = { id: uid('ev'), source: 'gmail', label: `${item.subject}`, capturedAt: item.receivedAt, reference: item.reference };
      if (a.action === 'add') {
        if (['failed', 'cancelled', 'pending'].includes(item.kind)) return s; // never an expense
        const tx = mkTx(s, { kind: 'expense', amount: item.amount, accountId: a.accountId ?? item.suggestedAccount ?? 'bca', categoryId: a.categoryId ?? item.suggestedCategory, merchant: item.merchant, description: item.subject.slice(0, 48), date: item.receivedAt }, [evd]);
        next = { ...next, transactions: [tx, ...next.transactions] };
      }
      if (a.action === 'link' && item.matchTxId) next = { ...next, transactions: next.transactions.map((t) => (t.id === item.matchTxId ? { ...t, evidence: [...t.evidence, evd] } : t)) };
      return audit(next, `Inbox: ${a.action} "${item.merchant}"`);
    }
    case 'gmail': return audit({ ...s, gmailConnected: a.connected }, a.connected ? 'Gmail connected (simulated)' : 'Gmail disconnected; tokens deleted');
    case 'statementParse': return { ...s, statement: { ...s.statement, state: 'parsed', lines: s.statement.lines.map((l) => ({ ...l, decision: l.result === 'new' && l.confidence === 'high' ? 'accept' : l.result === 'matched' && l.confidence === 'high' ? 'accept' : l.decision })) } };
    case 'statementDecision': return { ...s, statement: { ...s.statement, lines: s.statement.lines.map((l) => (l.id === a.lineId ? { ...l, decision: a.decision } : l)) } };
    case 'statementConfirm': {
      let next = s;
      const ev = (ref?: string): Evidence => ({ id: uid('ev'), source: 'statement', label: s.statement.fileName, capturedAt: s.today, reference: ref });
      for (const l of s.statement.lines) {
        if (l.decision !== 'accept') continue;
        if (l.result === 'matched' && l.matchTxId) next = { ...next, transactions: next.transactions.map((t) => (t.id === l.matchTxId ? { ...t, evidence: [...t.evidence, ev(l.reference)] } : t)) };
        if (l.result === 'new') {
          const kind = l.credit > 0 ? 'income' : 'expense';
          const tx = mkTx(s, { kind, amount: l.credit || l.debit, accountId: s.statement.account, date: `${l.date}T12:00`, description: l.description, categoryId: l.description === 'BIAYA ADM' ? 'fees' : l.description === 'BUNGA' ? undefined : 'gifts' }, [ev(l.reference)]);
          next = { ...next, transactions: [tx, ...next.transactions] };
        }
        if (l.result === 'duplicate' && l.matchTxId) next = { ...next, transactions: next.transactions.map((t) => (t.id === l.matchTxId ? { ...t, accountId: s.statement.account, evidence: [...t.evidence, ev(l.reference)], version: t.version + 1 } : t)) };
      }
      return audit({ ...next, statement: { ...next.statement, state: 'reconciled' } }, `Reconciled ${s.statement.fileName}`);
    }
    case 'revokeDevice': return audit({ ...s, devices: s.devices.map((d) => (d.id === a.id ? { ...d, revoked: true } : d)) }, 'Revoked a device');
    case 'resolveConflict': {
      const c = s.conflicts.find((x) => x.id === a.id)!;
      let next = { ...s, conflicts: s.conflicts.filter((x) => x.id !== a.id) };
      if (a.keep === 'remote') next = { ...next, transactions: next.transactions.map((t) => (t.merchant === 'Kaum Jakarta' ? { ...t, amount: 954_000, version: t.version + 1 } : t)) };
      return audit(next, `Resolved conflict on "${c.label}": kept ${a.keep === 'local' ? c.local : c.remote}`);
    }
    case 'adjustBalance': {
      const cur = balance(s, a.accountId);
      const diff = a.target - cur;
      if (diff === 0) return s;
      const tx = mkTx(s, { kind: 'adjustment', amount: diff, accountId: a.accountId, description: `Balance adjustment: ${a.note || 'manual'}` });
      return audit({ ...s, transactions: [tx, ...s.transactions] }, `Adjusted ${s.accounts.find((x) => x.id === a.accountId)?.name} by ${fmtIDR(diff, { sign: true })}`);
    }
    case 'addAccount': return audit({ ...s, accounts: [...s.accounts, a.account] }, `Added account ${a.account.name}`);
    case 'toggleTrip': return audit({ ...s, trips: s.trips.map((t) => ({ ...t, active: t.id === a.id ? !t.active : false })) }, 'Travel mode changed');
    case 'syncNow': return { ...s, outbox: 0 };
    case 'payCard': {
      if (seen(s, a.opId)) return s;
      const c = s.cards.find((x) => x.id === a.cardId)!;
      const name = s.accounts.find((x) => x.id === c.accountId)?.name;
      const tx = mkTx(s, { kind: 'cc_payment', amount: a.amount, accountId: a.fromAccount, toAccountId: c.accountId, description: `Pay ${name}` });
      return audit({ ...s, transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId], cards: s.cards.map((x) => (x.id === c.id ? { ...x, paidThisCycle: x.paidThisCycle + a.amount } : x)) }, `Paid ${fmtIDR(a.amount)} to ${name}`);
    }
    case 'receiveIncome': {
      if (seen(s, a.opId)) return s;
      const r = s.incomeRecords.find((x) => x.id === a.recordId)!;
      const src = s.incomeSources.find((x) => x.id === r.sourceId);
      const tx = mkTx(s, { kind: 'income', amount: a.amount, accountId: a.accountId, date: `${a.date}T09:00`, description: r.label, merchant: src?.payer, categoryId: src?.type === 'employment' ? 'salary' : 'freelance', links: { incomeSourceId: r.sourceId } });
      const received = r.received + a.amount;
      return audit({ ...s, transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId], incomeRecords: s.incomeRecords.map((x) => (x.id === r.id ? { ...x, received, status: received >= x.expected ? 'received' : 'partially_received', txIds: [...x.txIds, tx.id] } : x)) }, `Received ${fmtIDR(a.amount)} — ${r.label}`);
    }
    case 'invoicePayment': {
      if (seen(s, a.opId)) return s;
      const inv = s.invoices.find((x) => x.id === a.invoiceId)!;
      const tx = mkTx(s, { kind: 'business_revenue', amount: a.amount, accountId: 'biz', date: `${a.date}T10:00`, description: `${inv.number} payment`, merchant: s.clients.find((c) => c.id === inv.clientId)?.name, categoryId: 'biz-sales', links: { invoiceId: inv.id } });
      const paid = inv.paid + a.amount;
      return audit({ ...s, transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId], invoices: s.invoices.map((x) => (x.id === inv.id ? { ...x, paid, status: paid >= x.amount ? 'paid' : 'partially_paid' } : x)) }, `Invoice ${inv.number}: received ${fmtIDR(a.amount)}`);
    }
    case 'bizTx': {
      if (seen(s, a.opId)) return s;
      const tx = mkTx(s, { kind: a.kind, amount: a.amount, accountId: 'biz', toAccountId: a.kind === 'owner_withdrawal' ? 'bca' : undefined, date: `${a.date}T12:00`, description: a.description, categoryId: a.categoryId });
      return audit({ ...s, transactions: [tx, ...s.transactions], opIds: [...s.opIds, a.opId] }, `Business: ${a.description} ${fmtIDR(a.amount)}`);
    }
  }
}
