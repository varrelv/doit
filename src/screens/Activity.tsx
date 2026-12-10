import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../state/store';
import * as E from '../domain/engine';
import type { Transaction, TxKind } from '../domain/types';
import { Icon } from '../ui/icons';
import { Money, Page, CatIcon, accName, fmtDay, fmtTime, fmtLong, Sheet, Field, Confirm, Empty, Skeleton, Seg } from '../ui/kit';

export const KIND_LABEL: Record<TxKind, string> = {
  expense: 'Expense', income: 'Income', transfer: 'Transfer', refund: 'Refund', cc_payment: 'Card / PayLater payment', loan_out: 'Money lent',
  loan_in: 'Money borrowed', loan_repayment_received: 'Loan repayment received', loan_repayment_paid: 'Loan repayment paid',
  reimbursement_payment: 'Reimbursement received', business_revenue: 'Business revenue', business_expense: 'Business expense',
  owner_withdrawal: 'Owner withdrawal', adjustment: 'Balance adjustment',
};
const EFFECT: Record<TxKind, string> = {
  expense: 'Counts as spending (unless it is a work or business expense).',
  income: 'Counts as income and increases the receiving account.',
  transfer: 'Moves money between your own accounts. Not spending, not income.',
  refund: 'Offsets the original purchase, so that spending goes down.',
  cc_payment: 'Pays down card or PayLater debt. The purchases were already counted when you made them, so this is not spending.',
  loan_out: 'Reduces your cash and creates money owed to you. Not an expense.',
  loan_in: 'Increases your cash and creates a debt. Not income.',
  loan_repayment_received: 'Returns principal to your cash. Only interest (if any) counts as income.',
  loan_repayment_paid: 'Reduces your debt. Only interest (if any) counts as an expense.',
  reimbursement_payment: 'Pays back a work expense you covered. Not salary, not new income.',
  business_revenue: 'Counted in side-business revenue, not personal income.',
  business_expense: 'Counted in side-business expenses, not personal spending.',
  owner_withdrawal: 'Moves your own business money to a personal account. Neither a business expense nor new income.',
  adjustment: 'Corrects a balance to match reality; kept in the audit trail.',
};

export function txSign(t: Transaction, accountId?: string): number {
  if (accountId) return E.accountDelta({ ...t, status: 'completed', deletedAt: undefined }, accountId);
  if (['income', 'refund', 'loan_in', 'loan_repayment_received', 'reimbursement_payment', 'business_revenue'].includes(t.kind)) return E.idrOf(t);
  if (['transfer', 'cc_payment', 'owner_withdrawal'].includes(t.kind)) return 0;
  if (t.kind === 'adjustment') return t.amount;
  return -E.idrOf(t);
}

export function TxRow({ t, accountId }: { t: Transaction; accountId?: string }) {
  const { s } = useApp();
  const signed = txSign(t, accountId);
  const neutral = signed === 0 && !accountId;
  const sub = [
    t.kind === 'transfer' || t.kind === 'cc_payment' || t.kind === 'owner_withdrawal' ? `${accName(s, t.accountId)} → ${accName(s, t.toAccountId)}` : accName(s, t.accountId),
    fmtTime(t.date),
  ].filter(Boolean).join(' · ');
  const icon = ['transfer', 'cc_payment', 'owner_withdrawal'].includes(t.kind) ? 'swap' : t.kind.startsWith('loan') ? 'users' : t.kind === 'reimbursement_payment' ? 'briefcase' : null;
  return (
    <Link to={`/activity/${t.id}`} className="row clickable" style={t.status === 'failed' || t.status === 'cancelled' ? { opacity: 0.55 } : undefined}>
      {icon ? <div className="ico"><Icon name={icon} size={19} /></div> : <CatIcon s={s} id={t.categoryId} />}
      <div className="grow">
        <div className="title">{t.merchant ?? t.description}</div>
        <div className="meta">
          {t.status !== 'completed' && <span className={`badge ${t.status === 'pending' ? 'info' : 'danger'}`} style={{ marginRight: 6 }}>{t.status}</span>}
          {t.classification === 'work_reimbursable' && <span className="badge warn" style={{ marginRight: 6 }}>work · claim</span>}
          {(t.kind === 'business_revenue' || t.kind === 'business_expense') && <span className="badge" style={{ marginRight: 6 }}>business</span>}
          {t.kind === 'refund' && <span className="badge good" style={{ marginRight: 6 }}>refund</span>}
          {sub}
        </div>
      </div>
      <div className={`amt ${signed > 0 ? 'good' : ''} ${neutral ? 'muted' : ''}`} style={t.status === 'failed' ? { textDecoration: 'line-through' } : undefined}>
        {t.currency !== 'IDR' && <div className="xs faint"><Money v={t.amount} currency={t.currency} /></div>}
        {neutral ? <Money v={E.idrOf(t)} /> : <Money v={signed} sign />}
      </div>
    </Link>
  );
}

type Filter = 'all' | 'spend' | 'income' | 'moves' | 'work' | 'business' | 'issues';
const FILTERS: { v: Filter; l: string }[] = [
  { v: 'all', l: 'All' }, { v: 'spend', l: 'Spending' }, { v: 'income', l: 'Income' }, { v: 'moves', l: 'Transfers & loans' },
  { v: 'work', l: 'Work' }, { v: 'business', l: 'Business' }, { v: 'issues', l: 'Pending & failed' },
];

export function Activity() {
  const { s, prefs } = useApp();
  const [q, setQ] = useState('');
  const [f, setF] = useState<Filter>('all');
  const [acc, setAcc] = useState('');
  const [cat, setCat] = useState('');
  const list = useMemo(() => {
    const ql = q.toLowerCase();
    return s.transactions.filter((t) => !t.deletedAt).filter((t) => {
      if (ql && !`${t.merchant} ${t.description} ${t.notes ?? ''}`.toLowerCase().includes(ql)) return false;
      if (acc && t.accountId !== acc && t.toAccountId !== acc) return false;
      if (cat && t.categoryId !== cat) return false;
      switch (f) {
        case 'spend': return (t.kind === 'expense' && t.classification === 'personal') || t.kind === 'refund';
        case 'income': return t.kind === 'income';
        case 'moves': return ['transfer', 'cc_payment', 'owner_withdrawal', 'loan_out', 'loan_in', 'loan_repayment_paid', 'loan_repayment_received'].includes(t.kind);
        case 'work': return t.classification !== 'personal' || t.kind === 'reimbursement_payment';
        case 'business': return t.kind.startsWith('business') || t.kind === 'owner_withdrawal';
        case 'issues': return t.status !== 'completed';
        default: return true;
      }
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [s.transactions, q, f, acc, cat]);
  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of list.slice(0, 240)) { const d = t.date.slice(0, 10); m.set(d, [...(m.get(d) ?? []), t]); }
    return [...m.entries()];
  }, [list]);
  const spendTotal = list.filter(E.isPersonalSpend).reduce((a, t) => a + E.idrOf(t), 0);

  return (
    <Page title="Activity" sub="Every transaction, with where it came from and how it counts.">
      <div className="chips scroll" style={{ marginBottom: 12 }}>
        <Link to="/calendar" className="chip"><Icon name="calendar" size={14} /> Calendar</Link>
        <Link to="/inbox" className="chip"><Icon name="inbox" size={14} /> Receipt inbox {s.gmailConnected && s.inbox.filter((i) => i.state === 'new').length ? <span className="badge warn">{s.inbox.filter((i) => i.state === 'new').length}</span> : null}</Link>
        <Link to="/import" className="chip"><Icon name="file" size={14} /> Import statement</Link>
        <Link to="/reconcile" className="chip"><Icon name="check" size={14} /> Reconcile</Link>
      </div>
      <div className="search" style={{ marginBottom: 10 }}>
        <Icon name="search" size={18} className="faint" />
        <input placeholder="Search merchant, note…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search transactions" />
        {q && <button className="icon-btn plain" aria-label="Clear search" onClick={() => setQ('')}><Icon name="close" size={16} /></button>}
      </div>
      <div className="chips scroll" role="tablist" aria-label="Filter">
        {FILTERS.map((x) => <button key={x.v} className={`chip ${f === x.v ? 'on' : ''}`} onClick={() => setF(x.v)}>{x.l}</button>)}
      </div>
      <div className="grid-2" style={{ marginTop: 10 }}>
        <select className="input" value={acc} onChange={(e) => setAcc(e.target.value)} aria-label="Account filter"><option value="">All accounts</option>{s.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter"><option value="">All categories</option>{s.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <div className="small muted" style={{ margin: '12px 4px 0', display: 'flex', justifyContent: 'space-between', gap: 12 }}><span>{list.length} transactions</span>{spendTotal ? <span>Personal spending <Money v={spendTotal} compact /></span> : null}</div>
      {prefs.loading ? <div style={{ marginTop: 12 }}><Skeleton rows={6} /></div> : list.length === 0 ? (
        <Empty icon="search" title={s.transactions.length ? 'Nothing matches' : 'No transactions yet'} body={s.transactions.length ? 'Try another filter or search term.' : 'Use the + button to capture your first one.'} />
      ) : groups.map(([d, txs]) => (
        <div key={d}>
          <div className="date-head"><span>{fmtDay(d)}</span><span><Money v={txs.filter(E.isPersonalSpend).reduce((a, t) => a + E.idrOf(t), 0)} /></span></div>
          <div className="card list">{txs.map((t) => <TxRow key={t.id} t={t} />)}</div>
        </div>
      ))}
      {list.length > 240 && <p className="small muted" style={{ textAlign: 'center' }}>Showing the latest 240. Narrow with search or filters.</p>}
    </Page>
  );
}

export function TxDetail() {
  const { id } = useParams();
  const { s, dispatch, toast } = useApp();
  const nav = useNavigate();
  const t = s.transactions.find((x) => x.id === id);
  const [del, setDel] = useState(false);
  const [reimb, setReimb] = useState(false);
  if (!t) return <Page title="Not found" back><Empty icon="search" title="Transaction not found" body="It may have been deleted on another device." /></Page>;
  const claim = s.claims.find((c) => c.id === t.links?.claimId);
  const loan = s.loans.find((l) => l.id === t.links?.loanId);
  const refundOf = s.transactions.find((x) => x.id === t.links?.refundOf);
  const refunds = s.transactions.filter((x) => x.links?.refundOf === t.id);
  const sameMerchant = t.merchant ? s.transactions.filter((x) => x.merchant === t.merchant && x.id !== t.id && E.isPersonalSpend(x)) : [];
  const signed = txSign(t);
  return (
    <Page title={t.merchant ?? t.description} back actions={<button className="icon-btn" aria-label="Delete" onClick={() => setDel(true)}><Icon name="trash" size={18} /></button>}>
      <div className="cols">
        <div>
          <div className="card" style={{ textAlign: 'center', padding: '22px 16px' }}>
            <div className="small muted">{KIND_LABEL[t.kind]} · {fmtLong(t.date)} {fmtTime(t.date)}</div>
            <div className="amount-display" style={{ fontSize: 40 }}>{signed ? <Money v={signed} sign /> : <Money v={E.idrOf(t)} />}</div>
            {t.currency !== 'IDR' && <div className="small muted"><Money v={t.amount} currency={t.currency} /> at Rp {t.fxRate} ({t.fxRateDate}, stored with the transaction)</div>}
            <div style={{ marginTop: 8, display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
              <span className={`badge ${t.status === 'completed' ? 'good' : t.status === 'pending' ? 'info' : 'danger'}`}>{t.status}</span>
              {t.deletedAt && <span className="badge danger">deleted</span>}
              <span className="badge">{t.classification.replace(/_/g, ' ')}</span>
            </div>
          </div>
          <div className="note info" style={{ marginTop: 12 }}><Icon name="info" size={16} /><span>{t.status === 'failed' || t.status === 'cancelled' ? 'This payment did not go through, so it has no effect on balances or spending.' : t.status === 'pending' ? 'Pending: shown, but not counted in balances until it completes.' : EFFECT[t.kind]}{t.classification === 'work_reimbursable' && ' Excluded from personal spending and budgets because it is a reimbursable work expense.'}</span></div>

          <div className="card" style={{ marginTop: 12 }}>
            <div className="kv"><span className="k">Account</span><Link className="v" to={`/accounts/${t.accountId}`}>{accName(s, t.accountId)}{t.toAccountId ? ` → ${accName(s, t.toAccountId)}` : ''}</Link></div>
            <div className="kv"><span className="k">Category</span>
              <select className="input" style={{ maxWidth: 200, minHeight: 34, padding: '4px 8px', fontSize: 14 }} value={t.categoryId ?? ''} onChange={(e) => { dispatch({ type: 'updateTx', id: t.id, patch: { categoryId: e.target.value } }); toast('Category updated'); }} aria-label="Category">
                <option value="">None</option>{s.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
            {t.description && <div className="kv"><span className="k">Description</span><span className="v">{t.description}</span></div>}
            {t.paymentMethod && <div className="kv"><span className="k">Paid with</span><span className="v">{t.paymentMethod}</span></div>}
            {t.principal !== undefined && <div className="kv"><span className="k">Principal / interest</span><span className="v"><Money v={t.principal} /> / <Money v={t.interest ?? 0} /></span></div>}
            {t.notes && <div className="kv"><span className="k">Notes</span><span className="v">{t.notes}</span></div>}
            <div className="kv"><span className="k">Version</span><span className="v xs faint">v{t.version} · id {t.id}</span></div>
          </div>

          {t.kind === 'expense' && (
            <div className="card" style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 500, marginBottom: 8 }}>Expense type</div>
              <Seg label="Expense type" value={t.classification} onChange={(v) => {
                if (v === 'work_reimbursable' && !claim) { setReimb(true); return; }
                dispatch({ type: 'setClassification', txId: t.id, classification: v }); toast('Expense type updated');
              }} options={[{ value: 'personal', label: 'Personal' }, { value: 'work_reimbursable', label: 'Work · claim' }, { value: 'work_non_reimbursable', label: 'Work · own cost' }]} />
              {claim && <Link to={`/reimbursements/${claim.id}`} className="row clickable" style={{ marginTop: 8 }}><div className="ico sm"><Icon name="briefcase" size={16} /></div><div className="grow"><div className="title">Claim: {claim.purpose}</div><div className="meta">{E.claimSummary(s, claim).status.replace(/_/g, ' ')} · <Money v={E.claimSummary(s, claim).remaining} /> outstanding</div></div><Icon name="right" size={16} /></Link>}
            </div>
          )}
        </div>
        <div>
          <div className="section" style={{ marginTop: 12 }}><h2>Evidence</h2><span className="xs faint">{t.evidence.length} record{t.evidence.length > 1 ? 's' : ''} · one financial impact</span></div>
          <div className="card list">
            {t.evidence.map((e) => (
              <div className="row" key={e.id}>
                <div className="ico sm"><Icon name={({ gmail: 'mail', statement: 'file', receipt: 'receipt', screenshot: 'camera', voice: 'mic', text: 'text', shortcut: 'shortcut', manual: 'edit' } as Record<string, string>)[e.source]} size={16} /></div>
                <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{e.label}</div><div className="meta">{e.source} · {fmtDay(e.capturedAt)}{e.reference ? ` · ref ${e.reference}` : ''}</div></div>
              </div>
            ))}
          </div>
          {(loan || refundOf || refunds.length > 0) && (
            <>
              <div className="section"><h2>Linked</h2></div>
              <div className="card list">
                {loan && <Link to={`/loans/${loan.id}`} className="row clickable"><div className="ico sm"><Icon name="users" size={16} /></div><div className="grow"><div className="title">Loan · {loan.party}</div><div className="meta"><Money v={E.loanSummary(s, loan).outstanding} /> outstanding</div></div><Icon name="right" size={16} /></Link>}
                {refundOf && <Link to={`/activity/${refundOf.id}`} className="row clickable"><div className="ico sm"><Icon name="undo" size={16} /></div><div className="grow"><div className="title">Refund of {refundOf.description}</div><div className="meta">{fmtDay(refundOf.date)}</div></div><Money v={refundOf.amount} /></Link>}
                {refunds.map((r) => <Link key={r.id} to={`/activity/${r.id}`} className="row clickable"><div className="ico sm"><Icon name="undo" size={16} /></div><div className="grow"><div className="title">Refunded</div><div className="meta">{fmtDay(r.date)}</div></div><Money v={r.amount} className="good" /></Link>)}
              </div>
            </>
          )}
          {sameMerchant.length > 0 && (
            <>
              <div className="section"><h2>{t.merchant} history</h2><span className="xs faint">{sameMerchant.length + 1} visits · <Money v={sameMerchant.reduce((a, x) => a + E.idrOf(x), 0) + (E.isPersonalSpend(t) ? E.idrOf(t) : 0)} /> total</span></div>
              <div className="card list">{sameMerchant.slice(0, 5).map((x) => <TxRow key={x.id} t={x} />)}</div>
            </>
          )}
        </div>
      </div>
      <Confirm open={del} onClose={() => setDel(false)} danger title="Delete this transaction?" confirm="Delete"
        body={<>Balances and reports will no longer include it. A deletion marker syncs to your other devices, and you can undo right after.{claim && <><br /><br />It has a linked reimbursement claim, which stays so the history isn't lost.</>}</>}
        onConfirm={() => { dispatch({ type: 'deleteTx', id: t.id }); toast('Transaction deleted', () => dispatch({ type: 'restoreTx', id: t.id })); nav('/activity'); }} />
      <ReimburseSheet open={reimb} onClose={() => setReimb(false)} txId={t.id} />
    </Page>
  );
}

export function ReimburseSheet({ open, onClose, txId }: { open: boolean; onClose: () => void; txId: string }) {
  const { s, dispatch, toast } = useApp();
  const t = s.transactions.find((x) => x.id === txId);
  const [employer, setEmployer] = useState('PT Nusantara Digital');
  const [purpose, setPurpose] = useState(t?.description ?? '');
  const [deadline, setDeadline] = useState(E.addDays(s.today, 7));
  return (
    <Sheet open={open} onClose={onClose} title="Claim from work">
      <p className="small muted" style={{ marginTop: -6 }}>The expense stays as it is: one claim is created and linked to it. It moves out of your personal spending, and you'll get reminders before the deadline.</p>
      <Field label="Employer"><input className="input" value={employer} onChange={(e) => setEmployer(e.target.value)} /></Field>
      <Field label="Business purpose"><input className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)} /></Field>
      <Field label="Submit by" hint="Reminders: 3 days before, on the day, and if overdue."><input className="input" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></Field>
      <button className="btn primary block" disabled={!purpose} onClick={() => { dispatch({ type: 'markReimbursable', txId, deadline, employer, purpose }); toast('Claim created'); onClose(); }}>Create claim</button>
    </Sheet>
  );
}
