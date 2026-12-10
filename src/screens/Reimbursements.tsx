import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp, opId } from '../state/store';
import * as E from '../domain/engine';
import type { ClaimStatus } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Bar, Sheet, Field, AmountInput, Empty, accName, fmtDate, fmtLong, relDays, Seg } from '../ui/kit';

export const CLAIM: Record<ClaimStatus, { label: string; tone: string }> = {
  to_submit: { label: 'To submit', tone: 'warn' }, submitted: { label: 'Submitted', tone: 'info' }, under_review: { label: 'Under review', tone: 'info' },
  approved: { label: 'Approved, unpaid', tone: 'info' }, rejected: { label: 'Rejected', tone: 'danger' }, partially_reimbursed: { label: 'Partly paid', tone: 'warn' },
  reimbursed: { label: 'Reimbursed', tone: 'good' }, cancelled: { label: 'Cancelled', tone: '' },
};

export function Reimbursements() {
  const { s } = useApp();
  const [pay, setPay] = useState<string | undefined | null>(null);
  const [filter, setFilter] = useState<'open' | 'done'>('open');
  const t = E.reimbursementTotals(s);
  const order: (ClaimStatus | 'overdue')[] = ['to_submit', 'overdue', 'submitted', 'under_review', 'approved', 'partially_reimbursed', 'reimbursed', 'rejected'];
  const claims = s.claims.map((c) => ({ c, x: E.claimSummary(s, c) })).filter(({ x }) => (filter === 'open' ? !['reimbursed', 'rejected', 'cancelled'].includes(x.status) : ['reimbursed', 'rejected', 'cancelled'].includes(x.status)));
  const unmatched = s.reimbursementPayments.filter((p) => !p.claimId);
  return (
    <Page title="Reimbursements" back sub="Work expenses you paid for, until your employer pays you back." actions={<button className="btn sm" onClick={() => setPay(undefined)}><Icon name="plus" size={14} /> Payment received</button>}>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="small muted">Owed to you by work</div>
        <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.02em' }}><Money v={t.receivable} /></div>
        <div className="xs faint">A receivable, not cash. Approved claims aren't cash either, until the money arrives.</div>
      </div>
      <div className="grid-3">
        {order.map((k) => {
          const b = t.buckets[k];
          const meta = k === 'overdue' ? { label: 'Overdue to submit', tone: 'danger' } : CLAIM[k];
          return <div key={k} className="card tight"><div className="xs muted">{meta.label}</div><div style={{ fontWeight: 600 }}>{b?.count ?? 0} <span className="small muted" style={{ fontWeight: 400 }}>· <Money v={b?.amount ?? 0} compact /></span></div></div>;
        })}
      </div>
      <div style={{ marginTop: 16 }}><Seg label="Claims" value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Closed' }]} /></div>
      {claims.length === 0 ? <Empty icon="briefcase" title={filter === 'open' ? 'No open claims' : 'No closed claims'} body="Mark an expense as “Work · claim” when you capture it, or later from the transaction." /> : (
        <div className="card list" style={{ marginTop: 12 }}>
          {claims.map(({ c, x }) => (
            <Link to={`/reimbursements/${c.id}`} className="row clickable" key={c.id}>
              <div className="ico sm"><Icon name="briefcase" size={16} /></div>
              <div className="grow">
                <div className="title">{c.purpose}</div>
                <div className="meta">{c.employer} · {fmtDate(c.expenseDate)}{x.status === 'to_submit' ? ` · submit ${relDays(x.deadlineIn)}` : c.reference ? ` · ${c.reference}` : ''}</div>
              </div>
              <div className="amt"><Money v={x.status === 'reimbursed' ? x.paid : x.remaining || c.amount} /><div><span className={`badge ${x.overdue ? 'danger' : CLAIM[x.status].tone}`}>{x.overdue ? 'overdue' : CLAIM[x.status].label}</span></div></div>
            </Link>
          ))}
        </div>
      )}
      {unmatched.length > 0 && (
        <Section title="Payments not linked to a claim">
          <div className="card list">{unmatched.map((p) => <UnmatchedRow key={p.id} id={p.id} />)}</div>
        </Section>
      )}
      {pay !== null && <PaymentSheet claimId={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

function UnmatchedRow({ id }: { id: string }) {
  const { s, dispatch, toast } = useApp();
  const p = s.reimbursementPayments.find((x) => x.id === id)!;
  const open = s.claims.filter((c) => !['reimbursed', 'rejected', 'cancelled'].includes(E.claimSummary(s, c).status));
  return (
    <div className="row">
      <div className="grow"><div className="title"><Money v={p.amount} /> on {fmtDate(p.date)}</div><div className="meta">{accName(s, p.accountId)}{p.reference ? ` · ${p.reference}` : ''}</div></div>
      <select className="input" style={{ maxWidth: 200, minHeight: 36 }} defaultValue="" onChange={(e) => { if (e.target.value) { dispatch({ type: 'linkReimbursement', paymentId: p.id, claimId: e.target.value }); toast('Linked to claim'); } }} aria-label="Link to claim">
        <option value="">Link to claim…</option>{open.map((c) => <option key={c.id} value={c.id}>{c.purpose}</option>)}
      </select>
    </div>
  );
}

export function PaymentSheet({ claimId, onClose }: { claimId?: string; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [cid, setCid] = useState(claimId ?? '');
  const claim = s.claims.find((c) => c.id === cid);
  const rem = claim ? E.claimSummary(s, claim).remaining : 0;
  const [amt, setAmt] = useState(rem);
  const [acc, setAcc] = useState('bca');
  const [date, setDate] = useState(s.today);
  const [ref, setRef] = useState('');
  const open = s.claims.filter((c) => ['approved', 'partially_reimbursed', 'submitted', 'under_review'].includes(E.claimSummary(s, c).status));
  return (
    <Sheet open onClose={onClose} title="Reimbursement received">
      {!claimId && (
        <Field label="For which claim?" hint="Not sure? Leave it unlinked and match it later.">
          <select className="input" value={cid} onChange={(e) => { setCid(e.target.value); const c = s.claims.find((x) => x.id === e.target.value); setAmt(c ? E.claimSummary(s, c).remaining : 0); }}>
            <option value="">Not linked yet</option>{open.map((c) => <option key={c.id} value={c.id}>{c.purpose} · Rp {new Intl.NumberFormat('id-ID').format(E.claimSummary(s, c).remaining)}</option>)}
          </select>
        </Field>
      )}
      <Field label="Amount received" hint={claim ? <>Outstanding on this claim: <Money v={rem} /></> : undefined}><AmountInput key={cid} value={amt} onChange={setAmt} /></Field>
      <div className="grid-2">
        <Field label="Into"><select className="input" value={acc} onChange={(e) => setAcc(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Field label="Payment reference (optional)"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="NDG-RMB-…" /></Field>
      {claim && amt > rem && <div className="note warn" style={{ marginBottom: 12 }}>That's more than the claim's outstanding amount.</div>}
      <div className="note" style={{ marginBottom: 12 }}><Icon name="info" size={16} />Adds to {accName(s, acc)} and reduces what work owes you. It isn't salary and doesn't count as income; the original expense stays as it is.</div>
      <button className="btn primary block" disabled={!amt || (!!claim && amt > rem)} onClick={() => { dispatch({ type: 'recordReimbursement', opId: opId(), claimId: cid || undefined, amount: amt, accountId: acc, date, reference: ref || undefined }); toast(claim ? (amt >= rem ? 'Claim fully reimbursed' : 'Partial payment recorded') : 'Saved as unlinked payment'); onClose(); }}>Record <Money v={amt} /></button>
    </Sheet>
  );
}

export function ClaimDetail() {
  const { id } = useParams();
  const { s, dispatch, toast } = useApp();
  const c = s.claims.find((x) => x.id === id);
  const [pay, setPay] = useState(false);
  const [submit, setSubmit] = useState(false);
  const [ref, setRef] = useState('');
  if (!c) return <Page title="Claim" back><Empty icon="briefcase" title="Not found" body="" /></Page>;
  const x = E.claimSummary(s, c);
  const tx = s.transactions.find((t) => t.id === c.txId);
  const steps: ClaimStatus[] = ['to_submit', 'submitted', 'approved', 'reimbursed'];
  const reached = (st: ClaimStatus) => c.history.some((h) => h.status === st) || (st === 'reimbursed' && x.status === 'reimbursed');
  return (
    <Page title={c.purpose} back sub={`${c.employer}${c.project ? ` · ${c.project}` : ''} · ${c.category}`}>
      <div className="cols">
        <div>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="small muted">Claimed</span><span className={`badge ${x.overdue ? 'danger' : CLAIM[x.status].tone}`}>{x.overdue ? 'Overdue to submit' : CLAIM[x.status].label}</span></div>
            <div style={{ fontSize: 30, fontWeight: 600 }}><Money v={c.amount} /></div>
            <div style={{ margin: '10px 0 6px' }}><Bar value={x.paid} max={c.amount} positive /></div>
            <div className="kv small"><span className="k">Paid back</span><span className="v good"><Money v={x.paid} /></span></div>
            <div className="kv small"><span className="k">Still owed</span><span className="v"><Money v={x.status === 'rejected' ? 0 : x.remaining} /></span></div>
            <div className="kv small"><span className="k">Submission deadline</span><span className={`v ${x.overdue ? 'danger' : ''}`}>{fmtLong(c.deadline)}{x.status === 'to_submit' && ` (${relDays(x.deadlineIn)})`}</span></div>
            {c.reference && <div className="kv small"><span className="k">Claim reference</span><span className="v">{c.reference}</span></div>}
            <div className="kv small"><span className="k">Receipt</span><span className="v">{c.hasReceipt ? 'Attached' : <span className="warn">Missing</span>}</span></div>
          </div>
          <div className="card" style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', gap: 4 }}>
            {steps.map((st, i) => (
              <div key={st} style={{ flex: 1, textAlign: 'center' }}>
                <div style={{ width: 26, height: 26, borderRadius: 13, margin: '0 auto 4px', display: 'grid', placeItems: 'center', background: reached(st) ? 'var(--accent)' : 'var(--surface-2)', color: reached(st) ? 'var(--accent-ink)' : 'var(--faint)' }}>{reached(st) ? <Icon name="check" size={14} /> : i + 1}</div>
                <div className="xs muted">{['Submit', 'Submitted', 'Approved', 'Paid'][i]}</div>
              </div>
            ))}
          </div>
          <div className="grid-2" style={{ marginTop: 12 }}>
            {x.status === 'to_submit' && <button className="btn primary" onClick={() => setSubmit(true)}>Mark submitted</button>}
            {x.status === 'submitted' && <button className="btn" onClick={() => { dispatch({ type: 'setClaimStatus', claimId: c.id, status: 'under_review' }); toast('Under review'); }}>Under review</button>}
            {['submitted', 'under_review'].includes(x.status) && <button className="btn" onClick={() => { dispatch({ type: 'setClaimStatus', claimId: c.id, status: 'approved' }); toast('Marked approved — still not cash'); }}>Approved</button>}
            {['submitted', 'under_review', 'approved'].includes(x.status) && <button className="btn danger" onClick={() => { dispatch({ type: 'setClaimStatus', claimId: c.id, status: 'rejected', note: 'Rejected by employer' }); toast('Marked rejected'); }}>Rejected</button>}
            {['submitted', 'under_review', 'approved', 'partially_reimbursed'].includes(x.status) && <button className="btn primary" onClick={() => setPay(true)}>Record payment</button>}
          </div>
          {x.status === 'rejected' && tx && (
            <div className="card" style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 500 }}>What should happen to the expense?</div>
              <div className="small muted" style={{ margin: '4px 0 10px' }}>The original expense of <Money v={tx.amount} /> is kept as it was. Choose how it should count from now on.</div>
              <div className="grid-2">
                <button className="btn" onClick={() => { dispatch({ type: 'setClassification', txId: tx.id, classification: 'personal' }); toast('Now counts as personal spending'); }}>Personal</button>
                <button className="btn" onClick={() => { dispatch({ type: 'setClassification', txId: tx.id, classification: 'work_non_reimbursable' }); toast('Now a work cost you covered'); }}>Work · own cost</button>
              </div>
              <div className="xs faint" style={{ marginTop: 8 }}>Currently: {tx.classification.replace(/_/g, ' ')}</div>
            </div>
          )}
        </div>
        <div>
          {tx && <Section title="Original expense"><Link to={`/activity/${tx.id}`} className="card link" style={{ display: 'flex', justifyContent: 'space-between' }}><div><div style={{ fontWeight: 500 }}>{tx.merchant}</div><div className="small muted">{fmtLong(tx.date)} · {accName(s, tx.accountId)}</div></div><Money v={tx.amount} /></Link></Section>}
          <Section title="Payments">
            <div className="card list">{x.payments.length === 0 && <div className="empty small">No payments yet.</div>}{x.payments.map((p) => <Link to={`/activity/${p.txId}`} className="row clickable" key={p.id}><div className="ico sm"><Icon name="dn" size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{fmtLong(p.date)}</div><div className="meta">{accName(s, p.accountId)}{p.reference ? ` · ${p.reference}` : ''}</div></div><Money v={p.amount} className="good" /></Link>)}</div>
          </Section>
          <Section title="History">
            <div className="card list">{[...c.history].reverse().map((h, i) => <div className="row" key={i} style={{ minHeight: 42 }}><span className={`badge ${CLAIM[h.status].tone}`}>{CLAIM[h.status].label}</span><div className="grow small muted">{h.note}</div><span className="xs faint">{fmtDate(h.at)}</span></div>)}</div>
          </Section>
          <Section title="Reminders">
            <div className="card">{c.reminders.map((r) => <div className="kv small" key={r}><span className="k"><Icon name="bell" size={14} /> {r}</span><span className="badge good">on</span></div>)}{c.reminders.length === 0 && <div className="small muted">None</div>}
              <div className="xs faint" style={{ marginTop: 6 }}>Each reminder opens this claim. Shown in-app and on the Calendar; push needs the installed app.</div></div>
          </Section>
        </div>
      </div>
      {pay && <PaymentSheet claimId={c.id} onClose={() => setPay(false)} />}
      <Sheet open={submit} onClose={() => setSubmit(false)} title="Mark as submitted">
        <Field label="Claim reference from your company's system (optional)"><input className="input" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="EXP-26-…" /></Field>
        <p className="small muted">doit will remind you to follow up if it's not paid within 14 days.</p>
        <button className="btn primary block" onClick={() => { dispatch({ type: 'setClaimStatus', claimId: c.id, status: 'submitted', reference: ref || undefined }); toast('Submitted'); setSubmit(false); }}>Mark submitted</button>
      </Sheet>
    </Page>
  );
}
