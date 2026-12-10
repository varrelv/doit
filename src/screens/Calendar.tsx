import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import * as E from '../domain/engine';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Bar, Seg, fmtDate, fmtDay, Confirm, Proto, Stat } from '../ui/kit';
import { evIcon } from './Home';
import { TxRow } from './Activity';

const COLOR: Record<string, string> = { income: 'var(--good)', expected: '#7fae95', bill: '#b07a4f', card: '#8c3b3b', subscription: '#5d8a8a', installment: '#8c6b8f', loan_out: '#a06a3a', loan_in: '#3f6f5a', reimb: '#6b7f99', invoice: '#2f6b50', goal: '#b0925a', wish: '#a0705f', travel: '#4f7f8f' };
const IN_TYPES = ['income', 'expected', 'loan_in', 'invoice'];

export function Calendar() {
  const { s } = useApp();
  const [month, setMonth] = useState(E.monthKey(s.today));
  const [sel, setSel] = useState(s.today);
  const [filter, setFilter] = useState<'all' | 'in' | 'out'>('all');
  const all = E.calendarEvents(s).filter((e) => filter === 'all' || (filter === 'in' ? IN_TYPES.includes(e.type) : !IN_TYPES.includes(e.type)));
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + days) / 7) * 7 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1, 1 + i - lead)).toISOString().slice(0, 10);
    return { d, out: !d.startsWith(month), ev: all.filter((e) => e.date === d) };
  });
  const dayEv = all.filter((e) => e.date === sel);
  const monthEv = all.filter((e) => e.date.startsWith(month) && e.date >= s.today && !e.actual);
  const expIn = monthEv.filter((e) => IN_TYPES.includes(e.type)).reduce((a, e) => a + (e.amount ?? 0), 0);
  const expOut = monthEv.filter((e) => !IN_TYPES.includes(e.type) && !['goal', 'wish', 'travel'].includes(e.type)).reduce((a, e) => a + (e.amount ?? 0), 0);
  const shift = (n: number) => { const k = n > 0 ? E.prevMonth(month, -1) : E.prevMonth(month); setMonth(k); setSel(`${k}-01`); };
  return (
    <Page title="Calendar" back sub="Everything with a date: what's due, what's expected, what already arrived.">
      <div className="grid-2" style={{ marginBottom: 12 }}>
        <Stat k="Expected in (rest of month)" v={<span className="good"><Money v={expIn} compact /></span>} d="Not cash until received" />
        <Stat k="Due out (rest of month)" v={<Money v={expOut} compact />} d="Bills, cards, instalments, loans" />
      </div>
      <div className="cols">
        <div>
          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
              <button className="icon-btn plain" aria-label="Previous month" onClick={() => shift(-1)}><Icon name="left" /></button>
              <div style={{ flex: 1, textAlign: 'center', fontFamily: 'var(--serif)', fontSize: 19 }}>{fmtDate(`${month}-01`, { month: 'long', year: 'numeric' })}</div>
              <button className="icon-btn plain" aria-label="Next month" onClick={() => shift(1)}><Icon name="right" /></button>
            </div>
            <div style={{ marginBottom: 10 }}><Seg label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'in', label: 'Money in' }, { value: 'out', label: 'Money out' }]} /></div>
            <div className="cal" role="grid" aria-label="Financial calendar">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <div className="dow" key={d}>{d}</div>)}
              {cells.map((c) => (
                <button key={c.d} className={`cell ${c.out ? 'out' : ''} ${c.d === s.today ? 'today' : ''} ${c.d === sel ? 'sel' : ''}`} onClick={() => setSel(c.d)} aria-label={`${fmtDay(c.d)}, ${c.ev.length} items`}>
                  <span className="num">{Number(c.d.slice(8))}</span>
                  <span className="dots">{c.ev.slice(0, 6).map((e, i) => <i key={i} className="dot" style={e.actual ? { background: COLOR[e.type] } : { border: `1.5px solid ${COLOR[e.type]}`, background: IN_TYPES.includes(e.type) ? 'transparent' : COLOR[e.type] }} />)}</span>
                </button>
              ))}
            </div>
            <div className="legend" style={{ marginTop: 12 }}>
              <span><i style={{ background: 'var(--good)' }} />Received</span><span><i style={{ border: '1.5px solid #7fae95' }} />Expected in</span><span><i style={{ background: '#8c3b3b' }} />Cards</span><span><i style={{ background: '#b07a4f' }} />Bills</span><span><i style={{ background: '#6b7f99' }} />Claims</span><span><i style={{ background: '#a06a3a' }} />Loans</span>
            </div>
          </div>
        </div>
        <div>
          <Section title={fmtDay(sel)}>
            <div className="card list">
              {dayEv.length === 0 && <div className="empty small">Nothing on this day.</div>}
              {dayEv.map((e, i) => (
                <Link to={e.to} className="row clickable" key={i}>
                  <div className="ico sm" style={{ color: COLOR[e.type] }}><Icon name={evIcon(e.type)} size={16} /></div>
                  <div className="grow"><div className="title">{e.label}</div><div className="meta">{e.actual ? 'Received' : IN_TYPES.includes(e.type) ? 'Expected · not counted as cash' : e.type.replace('_', ' ')}</div></div>
                  {e.amount !== undefined && <div className={`amt ${IN_TYPES.includes(e.type) ? 'good' : ''}`}><Money v={e.amount} /></div>}
                </Link>
              ))}
            </div>
          </Section>
          <Section title="Next up">
            <div className="card list">
              {all.filter((e) => e.date > s.today && !e.actual).slice(0, 8).map((e, i) => (
                <Link to={e.to} className="row clickable" key={i}><span className="dot" style={{ width: 8, height: 8, borderRadius: 4, background: COLOR[e.type] }} /><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{e.label}</div><div className="meta">{fmtDay(e.date)}</div></div>{e.amount !== undefined && <Money v={e.amount} className={IN_TYPES.includes(e.type) ? 'good' : ''} />}</Link>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </Page>
  );
}

export function Travel() {
  const { s, dispatch, toast } = useApp();
  const [toggle, setToggle] = useState<string | null>(null);
  return (
    <Page title="Travel mode" back sub="Trip budgets in rupiah, spending in any currency. Original amounts and rates are kept.">
      {s.trips.map((t) => {
        const txs = s.transactions.filter((x) => x.links?.tripId === t.id && !x.deletedAt);
        const spent = txs.filter(E.isPersonalSpend).reduce((a, x) => a + E.idrOf(x), 0);
        const rate = s.rates.find((r) => r.currency === t.currency);
        const age = rate ? E.daysBetween(rate.date, s.today) : 0;
        const upcoming = t.start > s.today;
        return (
          <div className="card" key={t.id} style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <div><div style={{ fontFamily: 'var(--serif)', fontSize: 21 }}>{t.name}</div><div className="small muted">{t.destination} · {fmtDate(t.start)} – {fmtDate(t.end, { day: 'numeric', month: 'short', year: 'numeric' })} · {t.currency}</div></div>
              <button className={`btn sm ${t.active ? 'primary' : ''}`} onClick={() => setToggle(t.id)}><Icon name="plane" size={14} /> {t.active ? 'Travel mode on' : 'Turn on'}</button>
            </div>
            {rate && (
              <div className={`note ${age > 3 ? 'warn' : ''}`} style={{ marginTop: 12 }}><Icon name="globe" size={16} /><span>1 {t.currency} = Rp {rate.idrPerUnit.replace('.', ',')} · {rate.source} · {fmtDate(rate.date)}{age > 3 ? ` · cached ${age} days ago; it refreshes when you're online` : ''}. <Proto /></span></div>
            )}
            <div style={{ margin: '14px 0 6px' }}><Bar value={spent} max={t.budget} /></div>
            <div className="small muted">{upcoming ? <>Budget <Money v={t.budget} /> · starts in {E.daysBetween(s.today, t.start)} days</> : <><Money v={spent} /> spent of <Money v={t.budget} /></>}</div>
            <div className="grid-2" style={{ marginTop: 12 }}>
              {t.allocations.map((a) => {
                const sp = txs.filter((x) => x.categoryId === a.categoryId && E.isPersonalSpend(x)).reduce((q, x) => q + E.idrOf(x), 0);
                return <div className="card flat tight" key={a.categoryId}><div className="xs muted">{s.categories.find((c) => c.id === a.categoryId)?.name}</div><div className="small"><Money v={sp} compact /> / <Money v={a.amount} compact /></div><div style={{ marginTop: 6 }}><Bar value={sp} max={a.amount} thin /></div></div>;
              })}
            </div>
            {txs.length > 0 && (
              <>
                <div className="section" style={{ marginTop: 16 }}><h2 style={{ fontSize: 16 }}>Spending</h2></div>
                <div className="card flat list">{txs.sort((a, b) => a.date.localeCompare(b.date)).map((x) => <TxRow key={x.id} t={x} />)}</div>
                <div className="xs faint" style={{ marginTop: 6 }}>Foreign amounts show the original currency and the rupiah value at the rate stored with each transaction.</div>
              </>
            )}
          </div>
        );
      })}
      <Confirm open={!!toggle} onClose={() => setToggle(null)} title={s.trips.find((t) => t.id === toggle)?.active ? 'Turn off travel mode?' : 'Turn on travel mode?'} confirm="Confirm"
        body="While travel mode is on, new expenses default to this trip and its currency, and Home shows the trip budget. Nothing else changes."
        onConfirm={() => { dispatch({ type: 'toggleTrip', id: toggle! }); toast('Travel mode updated'); }} />
    </Page>
  );
}
