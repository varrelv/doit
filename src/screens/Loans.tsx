import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp, opId } from '../state/store';
import { uid } from '../state/reducer';
import * as E from '../domain/engine';
import type { Loan, LoanStatus } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Bar, Sheet, Field, AmountInput, Seg, Stat, Empty, accName, fmtDate, fmtLong, relDays, Confirm } from '../ui/kit';

export const LOAN_TONE: Record<LoanStatus, string> = { active: 'info', partially_repaid: 'warn', fully_repaid: 'good', overdue: 'danger', restructured: 'info', written_off: '', cancelled: '' };

export function Loans() {
  const { s } = useApp();
  const [dir, setDir] = useState<'lent' | 'borrowed'>('lent');
  const [add, setAdd] = useState(false);
  const list = s.loans.filter((l) => l.direction === dir);
  const out = (d: 'lent' | 'borrowed') => s.loans.filter((l) => l.direction === d).reduce((a, l) => a + E.loanSummary(s, l).outstanding, 0);
  return (
    <Page title="Loans & lending" back sub="Money between you and people you know. Separate from cards and PayLater." actions={<button className="icon-btn" aria-label="New loan" onClick={() => setAdd(true)}><Icon name="plus" /></button>}>
      <div className="grid-2" style={{ marginBottom: 12 }}>
        <Stat k="Owed to you" v={<span className="good"><Money v={out('lent')} compact /></span>} d="Not counted as cash" />
        <Stat k="You owe" v={<Money v={out('borrowed')} compact />} d="Scheduled payments are reserved" />
      </div>
      <Seg label="Direction" value={dir} onChange={setDir} options={[{ value: 'lent', label: 'Money I lent' }, { value: 'borrowed', label: 'Money I owe' }]} />
      {list.length === 0 ? <Empty icon="users" title="Nothing here" body="Record money you lent or borrowed to keep track of repayments." /> : (
        <div className="grid grid-auto" style={{ marginTop: 12 }}>
          {list.map((l) => {
            const x = E.loanSummary(s, l);
            return (
              <Link to={`/loans/${l.id}`} className="card link" key={l.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div><div style={{ fontWeight: 500 }}>{l.party}</div><div className="xs muted">{l.purpose}</div></div>
                  <span className={`badge ${LOAN_TONE[x.status]}`}>{x.status.replace(/_/g, ' ')}</span>
                </div>
                <div style={{ margin: '12px 0 6px' }}><Bar value={x.repaid} max={l.principal} positive /></div>
                <div className="xs faint"><Money v={x.repaid} /> repaid of <Money v={l.principal} /></div>
                <div className="kv small" style={{ marginTop: 6 }}><span className="k">Outstanding</span><span className="v"><Money v={x.outstanding} /></span></div>
                {x.outstanding > 0 && <div className={`xs ${x.dueIn < 0 ? 'danger' : 'muted'}`}>{x.dueIn < 0 ? `${-x.dueIn} days overdue` : `Due ${fmtDate(l.dueDate)} (${relDays(x.dueIn)})`}</div>}
              </Link>
            );
          })}
        </div>
      )}
      <NewLoan open={add} onClose={() => setAdd(false)} dir={dir} />
    </Page>
  );
}

function NewLoan({ open, onClose, dir }: { open: boolean; onClose: () => void; dir: 'lent' | 'borrowed' }) {
  const { s, dispatch, toast } = useApp();
  const [d, setD] = useState<'lent' | 'borrowed'>(dir);
  const [party, setParty] = useState('');
  const [amt, setAmt] = useState(0);
  const [acc, setAcc] = useState('bca');
  const [due, setDue] = useState(E.addDays(s.today, 30));
  const [purpose, setPurpose] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Record a loan">
      <Field label="Direction"><Seg label="Direction" value={d} onChange={setD} options={[{ value: 'lent', label: 'I lent money' }, { value: 'borrowed', label: 'I borrowed money' }]} /></Field>
      <div className="grid-2"><Field label={d === 'lent' ? 'Borrower' : 'Lender'}><input className="input" value={party} onChange={(e) => setParty(e.target.value)} /></Field><Field label="Amount"><AmountInput value={amt} onChange={setAmt} /></Field></div>
      <div className="grid-2">
        <Field label={d === 'lent' ? 'Paid from' : 'Received into'}><select className="input" value={acc} onChange={(e) => setAcc(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Repay by"><input type="date" className="input" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
      <Field label="Purpose"><input className="input" value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Optional" /></Field>
      <div className="note" style={{ marginBottom: 12 }}><Icon name="info" size={16} />{d === 'lent' ? 'Your cash goes down and a receivable is created. This is not an expense.' : 'Your cash goes up and a debt is created. This is not income.'}</div>
      <button className="btn primary block" disabled={!party || !amt} onClick={() => {
        const l: Loan = { id: uid('loan'), direction: d, party, principal: amt, currency: 'IDR', date: s.today, dueDate: due, purpose: purpose || '—', accountId: acc, arrangement: 'One payment', status: 'active', reminders: ['3 days before', 'On due date', 'Weekly when overdue'] };
        dispatch({ type: 'addLoan', opId: opId(), loan: l }); toast('Loan recorded'); onClose(); setParty(''); setAmt(0);
      }}>Save</button>
    </Sheet>
  );
}

export function LoanDetail() {
  const { id } = useParams();
  const { s, dispatch, toast } = useApp();
  const l = s.loans.find((x) => x.id === id);
  const [rep, setRep] = useState(false);
  const [wo, setWo] = useState(false);
  if (!l) return <Page title="Loan" back><Empty icon="users" title="Not found" body="" /></Page>;
  const x = E.loanSummary(s, l);
  const lent = l.direction === 'lent';
  return (
    <Page title={lent ? `${l.party} owes you` : `You owe ${l.party}`} back sub={`${l.purpose} · since ${fmtLong(l.date)}`}>
      <div className="cols">
        <div>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="small muted">Outstanding principal</span><span className={`badge ${LOAN_TONE[x.status]}`}>{x.status.replace(/_/g, ' ')}</span></div>
            <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}><Money v={x.outstanding} /></div>
            <div style={{ margin: '10px 0 6px' }}><Bar value={x.repaid} max={l.principal} positive /></div>
            <div className="kv small"><span className="k">Original principal</span><span className="v"><Money v={l.principal} /></span></div>
            <div className="kv small"><span className="k">Principal repaid</span><span className="v"><Money v={x.repaid} /></span></div>
            <div className="kv small"><span className="k">Interest {lent ? 'received' : 'paid'}</span><span className="v"><Money v={x.interest} /></span></div>
            <div className="kv small"><span className="k">Due date</span><span className={`v ${x.dueIn < 0 && x.outstanding ? 'danger' : ''}`}>{fmtDate(l.dueDate, { day: 'numeric', month: 'short', year: 'numeric' })} · {x.outstanding ? (x.dueIn < 0 ? `${-x.dueIn} days overdue` : relDays(x.dueIn)) : 'settled'}</span></div>
            <div className="kv small"><span className="k">{lent ? 'Lent from' : 'Received into'}</span><span className="v">{accName(s, l.accountId)}</span></div>
            <div className="kv small"><span className="k">Arrangement</span><span className="v">{l.arrangement}{l.interestRate ? ` · ${l.interestRate}%` : ''}</span></div>
            {l.notes && <div className="note" style={{ marginTop: 10 }}>{l.notes}</div>}
            {x.outstanding > 0 && !['written_off', 'cancelled'].includes(l.status) && (
              <div className="grid-2" style={{ marginTop: 14 }}>
                <button className="btn primary" onClick={() => setRep(true)}>{lent ? 'Record repayment' : 'Record a payment'}</button>
                {lent && <button className="btn" onClick={() => setWo(true)}>Write off…</button>}
              </div>
            )}
          </div>
          {x.status === 'overdue' && <div className="note warn" style={{ marginTop: 12 }}><Icon name="bell" size={16} /><span>Past the due date. doit keeps reminding you ({l.reminders.join(', ') || 'no reminders set'}) and never marks a loan repaid on its own. It stays open until you record repayments.</span></div>}
          {l.schedule && (
            <Section title="Schedule">
              <div className="card list">
                {l.schedule.map((sc) => {
                  const paidBy = s.loanRepayments.filter((r) => r.loanId === l.id && r.date <= sc.date).reduce((a, r) => a + r.principal, 0);
                  const needed = l.schedule!.filter((y) => y.date <= sc.date).reduce((a, y) => a + y.amount, 0);
                  const ok = paidBy >= needed;
                  const past = sc.date < s.today;
                  return <div className="row" key={sc.date} style={{ minHeight: 44 }}><Icon name={ok ? 'check' : past ? 'alert' : 'clock'} size={16} className={ok ? 'good' : past ? 'warn' : 'faint'} /><div className="grow small">{fmtDate(sc.date, { day: 'numeric', month: 'short', year: 'numeric' })}</div><Money v={sc.amount} /></div>;
                })}
              </div>
            </Section>
          )}
        </div>
        <div>
          <Section title="Repayment history">
            <div className="card list">
              {x.reps.length === 0 && <div className="empty small">No repayments yet.</div>}
              {x.reps.map((r) => (
                <Link key={r.id} to={r.txId ? `/activity/${r.txId}` : '#'} className="row clickable">
                  <div className="ico sm"><Icon name={lent ? 'dn' : 'up'} size={16} /></div>
                  <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{fmtLong(r.date)}</div><div className="meta">{accName(s, r.accountId)}{r.note ? ` · ${r.note}` : ''}</div></div>
                  <div className="amt"><Money v={r.principal + r.interest} />{r.interest > 0 && <div className="xs faint">incl. <Money v={r.interest} /> interest</div>}</div>
                </Link>
              ))}
            </div>
          </Section>
          <Section title="Reminders">
            <div className="card">{l.reminders.length ? l.reminders.map((r) => <div className="kv small" key={r}><span className="k"><Icon name="bell" size={14} /> {r}</span><span className="v badge good">on</span></div>) : <div className="small muted">None</div>}</div>
          </Section>
        </div>
      </div>
      {rep && <RepaySheet l={l} onClose={() => setRep(false)} />}
      <Confirm open={wo} onClose={() => setWo(false)} danger title="Write off this loan?" confirm="Write off"
        body={<>You expect not to get <b><Money v={x.outstanding} /></b> back from {l.party}. The loan and its history are kept and marked written off. You can still record a repayment later.</>}
        onConfirm={() => { dispatch({ type: 'setLoanStatus', loanId: l.id, status: 'written_off' }); toast('Marked written off'); }} />
    </Page>
  );
}

function RepaySheet({ l, onClose }: { l: Loan; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const x = E.loanSummary(s, l);
  const [principal, setPrincipal] = useState(Math.min(x.outstanding, x.nextScheduled?.amount ?? x.outstanding));
  const [interest, setInterest] = useState(0);
  const [acc, setAcc] = useState(l.accountId);
  const [date, setDate] = useState(s.today);
  const lent = l.direction === 'lent';
  return (
    <Sheet open onClose={onClose} title={lent ? `Repayment from ${l.party}` : `Payment to ${l.party}`}>
      <div className="grid-2"><Field label="Principal" hint={<>Outstanding <Money v={x.outstanding} /></>}><AmountInput value={principal} onChange={setPrincipal} /></Field><Field label="Interest (optional)"><AmountInput value={interest} onChange={setInterest} /></Field></div>
      <div className="grid-2">
        <Field label={lent ? 'Received into' : 'Paid from'}><select className="input" value={acc} onChange={(e) => setAcc(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <div className="card flat tight" style={{ marginBottom: 12 }}>
        <div className="kv small"><span className="k">Outstanding after</span><span className="v"><Money v={Math.max(0, x.outstanding - principal)} /></span></div>
        <div className="kv small"><span className="k">Counts as {lent ? 'income' : 'expense'}</span><span className="v"><Money v={interest} /> (interest only)</span></div>
      </div>
      {principal > x.outstanding && <div className="note warn" style={{ marginBottom: 12 }}>That's more than what's outstanding.</div>}
      <button className="btn primary block" disabled={!principal || principal > x.outstanding} onClick={() => { dispatch({ type: 'recordLoanRepayment', opId: opId(), loanId: l.id, principal, interest, accountId: acc, date }); toast(principal >= x.outstanding ? 'Loan fully repaid' : 'Repayment recorded'); onClose(); }}>Record <Money v={principal + interest} /></button>
    </Sheet>
  );
}
