import { useState } from 'react';
import { useApp, opId } from '../state/store';
import * as E from '../domain/engine';
import type { CreditCard } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Bar, Sheet, Field, AmountInput, Stat, accName, fmtDate, relDays, Seg, Explain } from '../ui/kit';

export function Cards() {
  const { s } = useApp();
  const [pay, setPay] = useState<CreditCard | null>(null);
  const until30 = E.addDays(s.today, 30), until90 = E.addDays(s.today, 90);
  const instDue = (until: string) => s.installments.reduce((a, i) => {
    let n = 0, d = i.nextDate;
    for (let k = i.paidMonths; k < i.totalMonths && d <= until; k++) { n++; const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + 1); d = x.toISOString().slice(0, 10); }
    return a + n * i.monthly;
  }, 0);
  return (
    <Page title="Cards & instalments" back sub="What you owe on cards, PayLater and financing, and when.">
      <div className="grid-2" style={{ marginBottom: 6 }}>
        <Stat k="Instalments · next 30 days" v={<Money v={instDue(until30)} compact />} />
        <Stat k="Instalments · next 90 days" v={<Money v={instDue(until90)} compact />} />
      </div>
      <div className="cols">
        <div>
          <Section title="Credit cards">
            <div className="grid">
              {s.cards.map((c) => {
                const bal = -E.balance(s, c.accountId);
                const due = c.statementBalance - c.paidThisCycle;
                const dueIn = E.daysBetween(s.today, c.dueDate);
                const payments = s.transactions.filter((t) => t.kind === 'cc_payment' && t.toAccountId === c.accountId && !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
                return (
                  <div className="card" key={c.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><div style={{ fontWeight: 500 }}>{accName(s, c.accountId)}</div><div className="xs muted">{c.issuer} · statement on the {c.statementDay}th · due the {c.dueDay}th</div></div><Icon name="card" className="muted" /></div>
                    <div style={{ margin: '12px 0 6px' }}><Bar value={bal} max={c.limit} /></div>
                    <div className="xs faint"><Money v={bal} /> used of <Money v={c.limit} /> limit (includes unbilled instalments)</div>
                    <div className="card flat tight" style={{ marginTop: 12, background: 'var(--surface-2)' }}>
                      <div className="kv small"><span className="k">Statement {fmtDate(c.statementDate)}</span><span className="v"><Money v={c.statementBalance} /></span></div>
                      <div className="kv small"><span className="k">Paid this cycle</span><span className="v"><Money v={c.paidThisCycle} /></span></div>
                      <div className="kv small"><span className="k">Minimum payment</span><span className="v"><Money v={c.minimumPayment} /></span></div>
                      <div className="kv small total"><span>Due {fmtDate(c.dueDate)} ({relDays(dueIn)})</span><span className={`v ${due > 0 && dueIn <= 5 ? 'warn' : ''}`}><Money v={Math.max(0, due)} /></span></div>
                    </div>
                    {due > 0 && <button className="btn primary sm block" style={{ marginTop: 10 }} onClick={() => setPay(c)}>Record a payment</button>}
                    {payments.length > 0 && <div className="xs faint" style={{ marginTop: 8 }}>Recent payments: {payments.map((p) => `${fmtDate(p.date)} Rp ${new Intl.NumberFormat('id-ID').format(p.amount)}`).join(' · ')}</div>}
                  </div>
                );
              })}
            </div>
          </Section>
        </div>
        <div>
          <Section title="Instalments & PayLater">
            <div className="card list">
              {s.installments.map((i) => (
                <div className="row" key={i.id} style={{ alignItems: 'flex-start' }}>
                  <div className="ico sm"><Icon name="layers" size={16} /></div>
                  <div className="grow">
                    <div className="title">{i.name}</div>
                    <div className="meta">{i.provider} · {i.kind === 'card_installment' ? 'on card statement' : i.paysFrom === 'cash' ? 'paid from cash' : ''}</div>
                    <div style={{ margin: '6px 0' }}><Bar value={i.paidMonths} max={i.totalMonths} thin positive /></div>
                    <div className="xs faint">{i.paidMonths}/{i.totalMonths} paid · original <Money v={i.original} compact /> · outstanding <Money v={(i.totalMonths - i.paidMonths) * i.monthly} compact /></div>
                  </div>
                  <div className="amt small"><Money v={i.monthly} /><div className="xs faint">next {fmtDate(i.nextDate)}</div></div>
                </div>
              ))}
            </div>
            <div className="note" style={{ marginTop: 10 }}><Icon name="info" size={16} /><span>The original purchase counted as spending once, when you bought it. Monthly instalments pay down that debt, so they're commitments, not new spending.</span></div>
          </Section>
        </div>
      </div>
      {pay && <PayCard c={pay} onClose={() => setPay(null)} />}
    </Page>
  );
}

function PayCard({ c, onClose }: { c: CreditCard; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const due = c.statementBalance - c.paidThisCycle;
  const [mode, setMode] = useState<'full' | 'min' | 'other'>('full');
  const [other, setOther] = useState(0);
  const [from, setFrom] = useState('bca');
  const amt = mode === 'full' ? due : mode === 'min' ? Math.min(due, c.minimumPayment) : other;
  return (
    <Sheet open onClose={onClose} title={`Pay ${accName(s, c.accountId)}`}>
      <Seg label="Payment amount" value={mode} onChange={setMode} options={[{ value: 'full', label: 'Full statement' }, { value: 'min', label: 'Minimum' }, { value: 'other', label: 'Other' }]} />
      <div className="amount-display" style={{ fontSize: 34, margin: '14px 0' }}>{mode === 'other' ? null : <Money v={amt} />}</div>
      {mode === 'other' && <Field label="Amount"><AmountInput value={other} onChange={setOther} /></Field>}
      <Field label="From"><select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name} · Rp {new Intl.NumberFormat('id-ID').format(E.balance(s, a.id))}</option>)}</select></Field>
      {mode === 'min' && <div className="note warn" style={{ marginBottom: 12 }}>Paying only the minimum usually means interest on the rest (around 1.75% a month for Indonesian cards).</div>}
      <div className="note" style={{ marginBottom: 12 }}><Icon name="swap" size={16} />Recorded as a payment from {accName(s, from)} to your card: not spending.</div>
      <button className="btn primary block" disabled={!amt} onClick={() => { dispatch({ type: 'payCard', opId: opId(), cardId: c.id, amount: amt, fromAccount: from }); toast('Card payment recorded'); onClose(); }}>Record <Money v={amt} /></button>
    </Sheet>
  );
}

export function Subscriptions() {
  const { s } = useApp();
  const list = s.subscriptions.map((x) => ({ ...x, idr: x.currency === 'IDR' ? x.amount : E.idrFromRate(s, x.amount, x.currency) })).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const monthly = list.reduce((a, x) => a + (x.frequency === 'monthly' ? x.idr : Math.round(x.idr / 12)), 0);
  return (
    <Page title="Subscriptions" back sub="Recurring payments, found by repeated charges or added by you.">
      <div className="grid-2">
        <Stat k="Per month" v={<Money v={monthly} compact />} d={`${list.length} subscriptions`} />
        <Stat k="Per year" v={<Money v={monthly * 12} compact />} d="Yearly plans spread monthly" />
      </div>
      <Section title="Upcoming charges">
        <div className="card list">
          {list.map((x) => (
            <div className="row" key={x.id}>
              <div className="ico sm"><Icon name="repeat" size={16} /></div>
              <div className="grow">
                <div className="title">{x.name} {x.previousAmount && x.amount > x.previousAmount && <span className="badge warn">price up</span>}</div>
                <div className="meta">{fmtDate(x.nextDate)} · {accName(s, x.accountId)} · {x.detected === 'recurring_pattern' ? 'detected from charges' : 'added manually'}</div>
              </div>
              <div className="amt">
                {x.currency !== 'IDR' && <div className="xs faint"><Money v={x.amount} currency={x.currency} /></div>}
                <Money v={x.idr} /><div className="xs faint">/{x.frequency === 'monthly' ? 'mo' : 'yr'} · <Money v={x.frequency === 'monthly' ? x.idr * 12 : x.idr} compact />/yr</div>
                {x.previousAmount && x.amount > x.previousAmount && <div className="xs warn">was <Money v={x.previousAmount} /></div>}
              </div>
            </div>
          ))}
        </div>
      </Section>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="small">How detection works</div>
        <Explain>A merchant charged at least 3 months in a row, on a similar day (±3 days), with an amount within ±10%, is suggested as a subscription. You confirm it before it's tracked. doit can't see whether you use a service, so it never labels one as unused. Foreign-currency prices use the latest cached rate.</Explain>
      </div>
    </Page>
  );
}
