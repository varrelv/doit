import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../state/store';
import { uid } from '../state/reducer';
import * as E from '../domain/engine';
import type { AccountType } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, AccIcon, Sheet, Field, AmountInput, Empty, Seg } from '../ui/kit';
import { TxRow } from './Activity';

const GROUPS: { label: string; test: (t: AccountType, scope: string) => boolean; note?: string }[] = [
  { label: 'Cash, bank & e-wallets', test: (t, sc) => sc === 'personal' && ['bank', 'cash', 'ewallet'].includes(t), note: 'Counted as available cash' },
  { label: 'Savings', test: (t, sc) => sc === 'personal' && t === 'savings', note: 'Set aside; not in Safe-to-Spend' },
  { label: 'Credit cards & PayLater', test: (t) => t === 'credit_card' || t === 'liability' },
  { label: 'Side business', test: (_t, sc) => sc === 'business', note: 'Kept separate from personal money' },
  { label: 'Investments & assets', test: (t) => t === 'investment' || t === 'asset', note: 'Values are estimates' },
];

export function Accounts() {
  const { s } = useApp();
  const [add, setAdd] = useState(false);
  return (
    <Page title="Accounts" sub="No bank logins. You choose what doit knows." actions={<button className="icon-btn" aria-label="Add account" onClick={() => setAdd(true)}><Icon name="plus" /></button>}>
      {s.accounts.length === 0 && <Empty icon="bank" title="No accounts yet" body="Add BCA, Jago, GoPay or cash with today's balance." action={<button className="btn primary" onClick={() => setAdd(true)}>Add an account</button>} />}
      <div className="grid-auto grid" style={{ alignItems: 'start' }}>
        {GROUPS.map((g) => {
          const list = s.accounts.filter((a) => a.active && g.test(a.type, a.scope));
          if (!list.length) return null;
          const total = list.reduce((x, a) => x + E.balance(s, a.id), 0);
          return (
            <div key={g.label}>
              <div className="section" style={{ marginTop: 10 }}><h2 style={{ fontSize: 17 }}>{g.label}</h2><span className="more" style={{ color: 'var(--text)' }}><Money v={total} /></span></div>
              {g.note && <div className="xs faint" style={{ margin: '-6px 2px 8px' }}>{g.note}</div>}
              <div className="card list">
                {list.map((a) => {
                  const pend = E.pendingFor(s, a.id);
                  const card = s.cards.find((c) => c.accountId === a.id);
                  return (
                    <Link to={`/accounts/${a.id}`} className="row clickable" key={a.id}>
                      <AccIcon s={s} id={a.id} />
                      <div className="grow"><div className="title">{a.name}</div><div className="meta">{a.institution}{a.mask ? ` ${a.mask}` : ''}{pend ? ` · Rp ${new Intl.NumberFormat('id-ID').format(pend)} pending` : ''}{a.restricted ? ' · locked until maturity' : ''}{card ? ` · limit ${new Intl.NumberFormat('id-ID', { notation: 'compact' }).format(card.limit)}` : ''}</div></div>
                      <div className="amt"><Money v={E.balance(s, a.id)} />{a.estimated && <div><span className="badge warn">estimate</span></div>}</div>
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <AddAccount open={add} onClose={() => setAdd(false)} />
    </Page>
  );
}

function AddAccount({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch, toast } = useApp();
  const [name, setName] = useState('');
  const [inst, setInst] = useState('');
  const [type, setType] = useState<AccountType>('bank');
  const [bal, setBal] = useState(0);
  const [scope, setScope] = useState<'personal' | 'business'>('personal');
  return (
    <Sheet open={open} onClose={onClose} title="Add account">
      <Field label="Type"><select className="input" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
        {[['bank', 'Bank account'], ['ewallet', 'E-wallet'], ['cash', 'Cash'], ['savings', 'Savings / deposit'], ['credit_card', 'Credit card'], ['liability', 'PayLater / other debt'], ['investment', 'Investment'], ['asset', 'Other asset']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select></Field>
      <div className="grid-2"><Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Mandiri Payroll" /></Field><Field label="Institution"><input className="input" value={inst} onChange={(e) => setInst(e.target.value)} placeholder="Bank Mandiri" /></Field></div>
      <Field label={type === 'credit_card' || type === 'liability' ? 'Amount owed today' : 'Balance today'}><AmountInput value={bal} onChange={setBal} /></Field>
      <Field label="Used for"><Seg label="Scope" value={scope} onChange={setScope} options={[{ value: 'personal', label: 'Personal' }, { value: 'business', label: 'Side business' }]} /></Field>
      <button className="btn primary block" disabled={!name} onClick={() => {
        dispatch({ type: 'addAccount', account: { id: uid('acc'), name, institution: inst || name, type, scope, currency: 'IDR', openingBalance: type === 'credit_card' || type === 'liability' ? -bal : bal, color: '#5f7a6a', active: true, estimated: type === 'investment' || type === 'asset' } });
        toast('Account added'); onClose(); setName(''); setBal(0);
      }}>Add account</button>
    </Sheet>
  );
}

export function AccountDetail() {
  const { id } = useParams();
  const { s, dispatch, toast } = useApp();
  const a = s.accounts.find((x) => x.id === id);
  const [adj, setAdj] = useState(false);
  const [target, setTarget] = useState(0);
  const [note, setNote] = useState('');
  if (!a) return <Page title="Account" back><Empty icon="bank" title="Not found" body="This account doesn't exist." /></Page>;
  const bal = E.balance(s, a.id);
  const txs = s.transactions.filter((t) => !t.deletedAt && (t.accountId === a.id || t.toAccountId === a.id)).sort((x, y) => y.date.localeCompare(x.date));
  const card = s.cards.find((c) => c.accountId === a.id);
  const adjustments = txs.filter((t) => t.kind === 'adjustment');
  return (
    <Page title={a.name} back sub={`${a.institution}${a.mask ? ' ' + a.mask : ''} · ${a.scope === 'business' ? 'Business' : 'Personal'}`}>
      <div className="cols">
        <div>
          <div className="card">
            <div className="small muted">{a.type === 'credit_card' || a.type === 'liability' ? 'Outstanding' : a.estimated ? 'Estimated value' : 'Balance'}</div>
            <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.02em' }}><Money v={bal} /></div>
            {E.pendingFor(s, a.id) > 0 && <div className="small muted">+ <Money v={E.pendingFor(s, a.id)} /> pending, not yet counted</div>}
            {card && <div className="small muted">Available credit <Money v={card.limit + bal} /> of <Money v={card.limit} /></div>}
            {a.notes && <div className="note" style={{ marginTop: 10 }}>{a.notes}</div>}
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => { setTarget(Math.abs(bal)); setAdj(true); }}><Icon name="edit" size={15} /> Adjust balance</button>
          </div>
          {adjustments.length > 0 && <div className="xs faint" style={{ margin: '6px 4px' }}>{adjustments.length} manual adjustment{adjustments.length > 1 ? 's' : ''} recorded in the audit trail.</div>}
        </div>
        <div>
          <Section title="Transactions">
            <div className="card list">{txs.slice(0, 60).map((t) => <TxRow key={t.id} t={t} accountId={a.id} />)}{txs.length === 0 && <div className="empty small">No transactions yet.</div>}</div>
          </Section>
        </div>
      </div>
      <Sheet open={adj} onClose={() => setAdj(false)} title="Adjust balance">
        <p className="small muted" style={{ marginTop: -6 }}>Use this when doit doesn't match your bank app. doit records the difference as an adjustment, so the history stays traceable.</p>
        <Field label={a.type === 'credit_card' ? 'Actual amount owed' : 'Actual balance'}><AmountInput value={target} onChange={setTarget} /></Field>
        <Field label="Reason"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Counted cash, bank fee…" /></Field>
        <div className="kv small"><span className="k">Difference</span><span className="v"><Money v={(a.type === 'credit_card' || a.type === 'liability' ? -target : target) - bal} sign /></span></div>
        <button className="btn primary block" style={{ marginTop: 12 }} onClick={() => { dispatch({ type: 'adjustBalance', accountId: a.id, target: a.type === 'credit_card' || a.type === 'liability' ? -target : target, note }); toast('Balance adjusted'); setAdj(false); }}>Save adjustment</button>
      </Sheet>
    </Page>
  );
}
