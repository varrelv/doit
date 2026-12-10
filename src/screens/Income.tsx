import { useState } from 'react';
import { useApp, opId } from '../state/store';
import * as E from '../domain/engine';
import type { IncomeRecord, Invoice } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Sheet, Field, AmountInput, Seg, Stat, accName, fmtDate, relDays, Explain, Bar } from '../ui/kit';
import { Bars } from './Insights';
import { TxRow } from './Activity';

const TYPE_LABEL: Record<string, string> = { employment: 'Employment', freelance: 'Freelance', consulting: 'Consulting', side_hustle: 'Side hustle', small_business: 'Small business', commission: 'Commission', rental: 'Rental', other: 'Other' };

export function Income() {
  const { s } = useApp();
  const [rec, setRec] = useState<IncomeRecord | null>(null);
  const months = [1, 2, 3].map((n) => E.prevMonth(E.monthKey(s.today), n));
  return (
    <Page title="Income sources" back sub="Where your money comes from. Expected income is planned for, never spent in advance.">
      <div className="cols">
        <div>
          <div className="grid">
            {s.incomeSources.map((src) => {
              const actual = months.reduce((a, m) => a + (E.incomeBySource(s, m).get(src.id) ?? 0), 0);
              const withdrawals = src.type === 'small_business' ? months.reduce((a, m) => a + E.businessMonth(s, m).withdrawals, 0) : 0;
              return (
                <div className="card" key={src.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <div><div style={{ fontWeight: 500 }}>{src.name}</div><div className="xs muted">{TYPE_LABEL[src.type]} · {src.payer}</div></div>
                    <span className={`badge ${src.active ? 'good' : ''}`}>{src.frequency}</span>
                  </div>
                  <div className="kv small" style={{ marginTop: 8 }}><span className="k">Expected</span><span className="v"><Money v={src.expected} />{src.frequency === 'monthly' ? ' / month' : ' per job'}{src.payDay ? ` · on the ${src.payDay}th` : ''}</span></div>
                  <div className="kv small"><span className="k">Received Sep–Nov</span><span className="v">{src.type === 'small_business' ? <><Money v={withdrawals} /> <span className="xs faint">(withdrawals)</span></> : <Money v={actual} />}</span></div>
                  <div className="kv small"><span className="k">Paid into</span><span className="v">{accName(s, src.accountId)}</span></div>
                  {src.withholding ? <div className="kv small"><span className="k">Tax / withholding</span><span className="v"><Money v={src.withholding} /> / month</span></div> : null}
                  {src.notes && <div className="xs faint" style={{ marginTop: 6 }}>{src.notes}</div>}
                </div>
              );
            })}
          </div>
        </div>
        <div>
          <Section title="Expected & received">
            <div className="card list">
              {s.incomeRecords.map((r) => {
                const due = E.daysBetween(s.today, r.dueDate);
                return (
                  <div className="row" key={r.id}>
                    <div className="grow">
                      <div className="title">{r.label}</div>
                      <div className="meta">{s.incomeSources.find((x) => x.id === r.sourceId)?.payer} · {fmtDate(r.dueDate)} ({relDays(due)})</div>
                      <div style={{ marginTop: 6, maxWidth: 220 }}><Bar value={r.received} max={r.expected} thin positive /></div>
                    </div>
                    <div className="amt">
                      <div><Money v={r.received} /> <span className="xs faint">/ <Money v={r.expected} compact /></span></div>
                      <span className={`badge ${r.status === 'received' ? 'good' : r.status === 'overdue' ? 'danger' : 'info'}`}>{r.status.replace(/_/g, ' ')}</span>
                      {r.status !== 'received' && r.status !== 'cancelled' && <div><button className="btn ghost sm" style={{ paddingRight: 0 }} onClick={() => setRec(r)}>Record payment</button></div>}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="note" style={{ marginTop: 10 }}><Icon name="info" size={16} /><span>Expected and invoiced income isn't counted as cash or in Safe-to-Spend. It becomes money only when you record it as received.</span></div>
          </Section>
        </div>
      </div>
      {rec && <ReceiveSheet r={rec} onClose={() => setRec(null)} />}
    </Page>
  );
}

function ReceiveSheet({ r, onClose }: { r: IncomeRecord; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [amt, setAmt] = useState(r.expected - r.received);
  const [acc, setAcc] = useState(s.incomeSources.find((x) => x.id === r.sourceId)?.accountId ?? 'bca');
  const [date, setDate] = useState(s.today);
  return (
    <Sheet open onClose={onClose} title={`Received: ${r.label}`}>
      <Field label="Amount received" hint={<>Outstanding: <Money v={r.expected - r.received} /></>}><AmountInput value={amt} onChange={setAmt} /></Field>
      <div className="grid-2">
        <Field label="Into"><select className="input" value={acc} onChange={(e) => setAcc(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Date"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <button className="btn primary block" disabled={!amt} onClick={() => { dispatch({ type: 'receiveIncome', opId: opId(), recordId: r.id, amount: amt, accountId: acc, date }); toast(amt < r.expected - r.received ? 'Partial payment recorded' : 'Marked received'); onClose(); }}>Record <Money v={amt} /></button>
    </Sheet>
  );
}

export function Business() {
  const { s } = useApp();
  const [month, setMonth] = useState(E.prevMonth(E.monthKey(s.today)));
  const [inv, setInv] = useState<Invoice | null>(null);
  const [add, setAdd] = useState<null | 'business_revenue' | 'business_expense' | 'owner_withdrawal'>(null);
  const b = E.businessMonth(s, month);
  const series = E.monthlySeries(s, 6).map((m) => ({ key: m.key, ...E.businessMonth(s, m.key) }));
  const receivable = E.receivablesInvoices(s);
  const txs = s.transactions.filter((t) => !t.deletedAt && (t.kind.startsWith('business') || t.kind === 'owner_withdrawal') && t.date.startsWith(month)).sort((x, y) => y.date.localeCompare(x.date));
  return (
    <Page title="Rumah Sangrai" back sub="Side business · small-batch roasted coffee. Lightweight tracking, not accounting.">
      <div className="chips" style={{ marginBottom: 12 }}>
        {series.map((m) => <button key={m.key} className={`chip ${month === m.key ? 'on' : ''}`} onClick={() => setMonth(m.key)}>{fmtDate(`${m.key}-01`, { month: 'short', year: 'numeric' })}</button>)}
      </div>
      <div className="cols">
        <div>
          <div className="grid-2">
            <Stat k="Revenue" v={<Money v={b.revenue} compact />} d="Money customers paid" />
            <Stat k="Expenses" v={<Money v={b.expenses} compact />} d="Beans, packaging, shipping, ads" />
            <Stat k="Estimated profit" v={<Money v={b.profit} compact />} d="Revenue − expenses, before tax" />
            <Stat k="Taken home" v={<Money v={b.withdrawals} compact />} d="Owner withdrawals to BCA" />
          </div>
          <div className="note info" style={{ marginTop: 12 }}><Icon name="info" size={16} /><span><b>Revenue isn't profit, and profit isn't your cash.</b> Profit stays in the business account until you withdraw it. A withdrawal is a transfer to yourself: not a business expense and not new personal income.</span></div>
          <div className="grid-3" style={{ marginTop: 12 }}>
            <button className="btn sm" onClick={() => setAdd('business_revenue')}><Icon name="plus" size={14} /> Revenue</button>
            <button className="btn sm" onClick={() => setAdd('business_expense')}><Icon name="plus" size={14} /> Expense</button>
            <button className="btn sm" onClick={() => setAdd('owner_withdrawal')}><Icon name="swap" size={14} /> Withdraw</button>
          </div>
          <Section title="Six months">
            <div className="card"><Bars data={series} keys={['revenue', 'expenses', 'profit']} colors={['var(--accent)', '#c7a46a', '#6b7f99']} />
              <div className="legend" style={{ marginTop: 10 }}><span><i style={{ background: 'var(--accent)' }} />Revenue</span><span><i style={{ background: '#c7a46a' }} />Expenses</span><span><i style={{ background: '#6b7f99' }} />Profit</span></div></div>
          </Section>
          <Section title="Transactions">
            <div className="card list">{txs.map((t) => <TxRow key={t.id} t={t} />)}{txs.length === 0 && <div className="empty small">Nothing this month.</div>}</div>
          </Section>
        </div>
        <div>
          <Section title="Invoices">
            <div className="small muted" style={{ margin: '-4px 2px 8px' }}>Unpaid: <Money v={receivable} /> (receivable, not cash)</div>
            <div className="card list">
              {s.invoices.map((i) => {
                const due = E.daysBetween(s.today, i.due);
                const overdue = i.status !== 'paid' && due < 0;
                return (
                  <button className="row clickable" key={i.id} style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--line)', textAlign: 'left' }} onClick={() => i.status !== 'paid' && setInv(i)}>
                    <div className="grow"><div className="title">{i.number} · {s.clients.find((c) => c.id === i.clientId)?.name}</div><div className="meta">{i.description} · due {fmtDate(i.due)}</div></div>
                    <div className="amt"><Money v={i.amount - i.paid} />{i.paid > 0 && i.status !== 'paid' && <div className="xs faint">of <Money v={i.amount} compact /></div>}<div><span className={`badge ${i.status === 'paid' ? 'good' : overdue ? 'danger' : i.status === 'partially_paid' ? 'warn' : 'info'}`}>{overdue ? 'overdue' : i.status.replace(/_/g, ' ')}</span></div></div>
                  </button>
                );
              })}
            </div>
          </Section>
          <Section title="Clients">
            <div className="card list">{s.clients.map((c) => <div className="row" key={c.id}><div className="ico sm"><Icon name="user" size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{c.name}</div><div className="meta">{c.contact}</div></div><span className="small muted">{s.invoices.filter((i) => i.clientId === c.id).length} invoices</span></div>)}</div>
          </Section>
          <div className="card" style={{ marginTop: 12 }}>
            <div className="kv small"><span className="k">Business expenses in personal spending reports</span><span className="v">Off</span></div>
            <Explain>Out of scope on purpose: inventory, stock, SKUs, POS, payroll, tax filing and full balance sheets. The data model keeps business transactions separate, so these can be added later without restructuring.</Explain>
          </div>
        </div>
      </div>
      {inv && <InvoicePay inv={inv} onClose={() => setInv(null)} />}
      {add && <BizTx kind={add} onClose={() => setAdd(null)} />}
    </Page>
  );
}

function InvoicePay({ inv, onClose }: { inv: Invoice; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [amt, setAmt] = useState(inv.amount - inv.paid);
  return (
    <Sheet open onClose={onClose} title={`Payment for ${inv.number}`}>
      <p className="small muted" style={{ marginTop: -6 }}>{s.clients.find((c) => c.id === inv.clientId)?.name} · <Money v={inv.amount - inv.paid} /> outstanding</p>
      <Field label="Amount received into Rumah Sangrai — Jago"><AmountInput value={amt} onChange={setAmt} /></Field>
      <button className="btn primary block" disabled={!amt || amt > inv.amount - inv.paid} onClick={() => { dispatch({ type: 'invoicePayment', opId: opId(), invoiceId: inv.id, amount: amt, date: s.today }); toast('Payment recorded as business revenue'); onClose(); }}>Record payment</button>
    </Sheet>
  );
}

function BizTx({ kind, onClose }: { kind: 'business_revenue' | 'business_expense' | 'owner_withdrawal'; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [amt, setAmt] = useState(0);
  const [desc, setDesc] = useState(kind === 'owner_withdrawal' ? 'Owner withdrawal to personal' : '');
  const [cat, setCat] = useState(kind === 'business_revenue' ? 'biz-sales' : 'biz-stock');
  const title = { business_revenue: 'Business revenue', business_expense: 'Business expense', owner_withdrawal: 'Withdraw to personal' }[kind];
  return (
    <Sheet open onClose={onClose} title={title}>
      <Field label="Amount"><AmountInput value={amt} onChange={setAmt} autoFocus /></Field>
      <Field label="Description"><input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
      {kind === 'business_expense' && <Field label="Category"><Seg label="Category" value={cat} onChange={setCat} options={[{ value: 'biz-stock', label: 'Supplies' }, { value: 'biz-ship', label: 'Shipping' }, { value: 'biz-ads', label: 'Marketing' }]} /></Field>}
      {kind === 'owner_withdrawal' && <div className="note" style={{ marginBottom: 12 }}><Icon name="swap" size={16} />From Rumah Sangrai — Jago to BCA Tahapan. Not a business expense, not personal income.</div>}
      <button className="btn primary block" disabled={!amt || !desc} onClick={() => { dispatch({ type: 'bizTx', opId: opId(), kind, amount: amt, description: desc, categoryId: kind === 'owner_withdrawal' ? undefined : cat, date: s.today }); toast('Saved'); onClose(); }}>Save</button>
    </Sheet>
  );
}
