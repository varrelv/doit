import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp, opId } from '../state/store';
import { uid } from '../state/reducer';
import * as E from '../domain/engine';
import type { Allocation, PlanType, PocketPlan, Goal } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Bar, Section, Sheet, Field, AmountInput, Empty, fmtDate, fmtDay, Confirm, CatIcon, accName, Explain } from '../ui/kit';
import { TxRow } from './Activity';

const TYPES: Record<PlanType, { label: string; hint: string }> = {
  time: { label: 'Time', hint: 'Weekend, week, month, payday to payday' },
  activity: { label: 'Activity', hint: 'Dining, coffee, outings' },
  event: { label: 'Event', hint: 'Weddings, birthdays, holidays' },
  purchase: { label: 'Purchase', hint: 'Gadgets, furniture, wishlist' },
  goal: { label: 'Goal', hint: 'Travel, education, savings' },
};

/** Deterministic suggestion: mean of each category over the previous 3 full months, rounded to Rp 50.000. */
export function suggest(s: ReturnType<typeof useApp>['s'], cats: string[]): Allocation[] {
  const cur = E.monthKey(s.today);
  return cats.map((c) => {
    const vals = [1, 2, 3].map((n) => { const [a, b] = E.monthRange(E.prevMonth(cur, n)); return E.spendingIn(s, a, b, (t) => t.categoryId === c); });
    const mean = vals.reduce((x, y) => x + y, 0) / 3;
    return { categoryId: c, amount: Math.round(mean / 50_000) * 50_000 };
  });
}

export function Plans() {
  const { s } = useApp();
  const [type, setType] = useState<PlanType | 'all'>('all');
  const [add, setAdd] = useState(false);
  const plans = s.plans.filter((p) => type === 'all' || p.type === type);
  return (
    <Page title="Pocket Plans" sub="Flexible budgets that overlap freely. A transaction can show up in several plans and still counts once." actions={<button className="icon-btn" aria-label="New plan" onClick={() => setAdd(true)}><Icon name="plus" /></button>}>
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={`chip ${type === 'all' ? 'on' : ''}`} onClick={() => setType('all')}>All</button>
        {(Object.keys(TYPES) as PlanType[]).map((t) => <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{TYPES[t].label}</button>)}
        <Link to="/goals" className="chip"><Icon name="target" size={14} /> Goals</Link>
      </div>
      {plans.length === 0 ? <Empty icon="layers" title="No plans here" body={type === 'all' ? 'Start with a payday-to-payday plan; doit can suggest amounts from your history.' : TYPES[type].hint} action={<button className="btn primary" onClick={() => setAdd(true)}>Create a plan</button>} /> : (
        <div className="grid grid-auto">
          {plans.map((p) => {
            const v = E.planSpent(s, p);
            const active = E.planActive(s, p);
            return (
              <Link to={`/plans/${p.id}`} className="card link" key={p.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <div><div style={{ fontWeight: 500 }}>{p.name}</div><div className="xs muted">{TYPES[p.type].label} · {p.period}</div></div>
                  <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 600 }} className={v.remaining < 0 ? 'danger' : ''}><Money v={v.remaining} /></div><div className="xs muted">{v.remaining < 0 ? 'over' : 'left'}</div></div>
                </div>
                <div style={{ margin: '12px 0 6px' }}><Bar value={v.spent} max={v.allocated} /></div>
                <div className="xs faint"><Money v={v.spent} /> of <Money v={v.allocated} /> · {p.allocations.length} categories{!active && s.today < p.start ? ' · starts ' + fmtDate(p.start) : ''}{p.essential ? ' · reserved in Safe-to-Spend' : ''}</div>
              </Link>
            );
          })}
        </div>
      )}
      <NewPlan open={add} onClose={() => setAdd(false)} />
    </Page>
  );
}

function NewPlan({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [name, setName] = useState('');
  const [type, setType] = useState<PlanType>('time');
  const [start, setStart] = useState(s.today);
  const [end, setEnd] = useState(E.addDays(s.payday, -1));
  const [allocs, setAllocs] = useState<Allocation[]>([{ categoryId: 'dining', amount: 0 }]);
  const lifestyle = s.categories.filter((c) => ['essential', 'lifestyle'].includes(c.group));
  return (
    <Sheet open={open} onClose={onClose} title="New Pocket Plan">
      <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Payday to payday" /></Field>
      <Field label="Kind of plan" hint={TYPES[type].hint}><select className="input" value={type} onChange={(e) => setType(e.target.value as PlanType)}>{(Object.keys(TYPES) as PlanType[]).map((t) => <option key={t} value={t}>{TYPES[t].label}</option>)}</select></Field>
      <div className="grid-2"><Field label="From"><input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></Field><Field label="To"><input type="date" className="input" value={end} onChange={(e) => setEnd(e.target.value)} /></Field></div>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 8 }}><span className="small muted" style={{ flex: 1 }}>Allocations</span><button className="btn ghost sm" onClick={() => setAllocs(suggest(s, allocs.map((a) => a.categoryId)))}><Icon name="sparkle" size={15} /> Suggest from history</button></div>
      {allocs.map((a, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <select className="input" style={{ flex: 1 }} value={a.categoryId} onChange={(e) => setAllocs(allocs.map((x, j) => (j === i ? { ...x, categoryId: e.target.value } : x)))}>{lifestyle.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <div style={{ flex: 1 }}><AmountInput key={`${i}-${a.amount}`} value={a.amount} onChange={(n) => setAllocs(allocs.map((x, j) => (j === i ? { ...x, amount: n } : x)))} /></div>
        </div>
      ))}
      <button className="btn sm" onClick={() => setAllocs([...allocs, { categoryId: 'coffee', amount: 0 }])}><Icon name="plus" size={14} /> Category</button>
      <div className="xs faint" style={{ margin: '8px 0 14px' }}>Suggestions use your average of the last 3 months, rounded. Nothing changes until you save.</div>
      <button className="btn primary block" disabled={!name || allocs.every((a) => !a.amount)} onClick={() => {
        dispatch({ type: 'addPlan', plan: { id: uid('plan'), name, type, period: `${fmtDate(start)} – ${fmtDate(end)}`, start, end, emoji: '◌', allocations: allocs.filter((a) => a.amount > 0) } });
        toast('Plan created'); onClose(); setName('');
      }}>Create plan</button>
    </Sheet>
  );
}

export function PlanDetail() {
  const { id } = useParams();
  const { s, dispatch, toast } = useApp();
  const p = s.plans.find((x) => x.id === id);
  const [flex, setFlex] = useState(false);
  const [sug, setSug] = useState(false);
  if (!p) return <Page title="Plan" back><Empty icon="layers" title="Plan not found" body="" /></Page>;
  const v = E.planSpent(s, p);
  const cats = new Set(p.allocations.map((a) => a.categoryId));
  const txs = s.transactions.filter((t) => E.isPersonalSpend(t) && E.inRange(t.date, p.start, p.end) && cats.has(t.categoryId ?? '') && (!p.strict || p.includeTxIds?.includes(t.id))).sort((a, b) => b.date.localeCompare(a.date));
  const others = s.plans.filter((o) => o.id !== p.id && o.allocations.some((a) => cats.has(a.categoryId)) && o.start <= p.end && o.end >= p.start);
  const moves = s.flexMoves.filter((m) => m.planId === p.id);
  const suggestion = suggest(s, p.allocations.map((a) => a.categoryId));
  const isWeekend = p.id === 'plan-weekend';
  const wk = isWeekend ? E.calendarEvents(s).filter((e) => !e.actual && e.date >= p.start && e.date <= p.end) : [];
  return (
    <Page title={p.name} back sub={`${TYPES[p.type].label} plan · ${p.period}`}>
      <div className="cols">
        <div>
          <div className="card">
            <div className="grid-3" style={{ gap: 6 }}>
              <div><div className="xs muted">Allocated</div><div style={{ fontWeight: 600 }}><Money v={v.allocated} /></div></div>
              <div><div className="xs muted">Spent</div><div style={{ fontWeight: 600 }}><Money v={v.spent} /></div></div>
              <div><div className="xs muted">Remaining</div><div style={{ fontWeight: 600 }} className={v.remaining < 0 ? 'danger' : 'good'}><Money v={v.remaining} /></div></div>
            </div>
            <div style={{ marginTop: 12 }}><Bar value={v.spent} max={v.allocated} /></div>
            {v.pending > 0 && <div className="xs faint" style={{ marginTop: 6 }}><Money v={v.pending} /> pending, not counted yet</div>}
            <div className="grid-2" style={{ marginTop: 14 }}>
              <button className="btn" onClick={() => setFlex(true)}><Icon name="flex" size={16} /> Pocket Flex</button>
              <button className="btn" onClick={() => setSug(true)}><Icon name="sparkle" size={16} /> Suggestions</button>
            </div>
          </div>
          {isWeekend && (
            <div className="card" style={{ marginTop: 12 }}>
              <div style={{ fontWeight: 500, marginBottom: 6 }}><Icon name="sun" size={16} /> Weekend Mode</div>
              <div className="small muted">Fri 11 – Sun 13 Dec. {wk.length ? `${wk.length} thing${wk.length > 1 ? 's' : ''} due:` : 'No bills or commitments this weekend.'}</div>
              {wk.map((e, i) => <div className="kv small" key={i}><span className="k">{e.label} · {fmtDay(e.date)}</span><span className="v"><Money v={e.amount ?? 0} /></span></div>)}
            </div>
          )}
          <Section title="Categories">
            <div className="card list">
              {v.rows.map((r) => {
                const c = s.categories.find((x) => x.id === r.categoryId);
                return (
                  <div className="row" key={r.categoryId} style={{ flexWrap: 'wrap' }}>
                    <CatIcon s={s} id={r.categoryId} size={30} />
                    <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{c?.name}</div><div style={{ marginTop: 6 }}><Bar value={r.spent} max={r.allocated} thin /></div></div>
                    <div className="amt small"><Money v={r.allocated - r.spent} /><div className="xs faint"><Money v={r.spent} /> / <Money v={r.allocated} compact /></div></div>
                  </div>
                );
              })}
            </div>
          </Section>
          {moves.length > 0 && (
            <Section title="Flex history">
              <div className="card list">{moves.map((m) => <div className="row" key={m.id}><Icon name="flex" size={16} className="muted" /><div className="grow small">{s.categories.find((c) => c.id === m.from)?.name} → {s.categories.find((c) => c.id === m.to)?.name}</div><Money v={m.amount} /></div>)}</div>
            </Section>
          )}
        </div>
        <div>
          {others.length > 0 && <div className="note info" style={{ marginTop: 12 }}><Icon name="layers" size={16} /><span>Overlaps with {others.map((o) => o.name).join(', ')}. Shared transactions appear in each plan but count once in your actual spending.</span></div>}
          <Section title="Transactions in this plan">
            <div className="card list">{txs.slice(0, 40).map((t) => <TxRow key={t.id} t={t} />)}{txs.length === 0 && <div className="empty small">Nothing spent yet.</div>}</div>
          </Section>
        </div>
      </div>
      <FlexSheet open={flex} onClose={() => setFlex(false)} plan={p} />
      <Sheet open={sug} onClose={() => setSug(false)} title="Suggested amounts">
        <p className="small muted" style={{ marginTop: -6 }}>Based on your average for each category over Sep–Nov, rounded to Rp 50.000. Nothing changes unless you apply it.</p>
        <div className="card flat">
          {p.allocations.map((a, i) => <div className="kv" key={a.categoryId}><span className="k">{s.categories.find((c) => c.id === a.categoryId)?.name}</span><span className="v"><Money v={a.amount} compact /> → <b><Money v={suggestion[i].amount} compact /></b></span></div>)}
          <div className="kv total"><span>Total</span><span className="v"><Money v={v.allocated} compact /> → <Money v={suggestion.reduce((x, y) => x + y.amount, 0)} compact /></span></div>
        </div>
        <Explain>For each category: sum of completed personal expenses (minus refunds) in each of the last 3 full months, averaged.</Explain>
        <div className="grid-2" style={{ marginTop: 12 }}><button className="btn" onClick={() => setSug(false)}>Keep mine</button><button className="btn primary" onClick={() => { dispatch({ type: 'setAllocations', planId: p.id, allocations: suggestion }); toast('Suggestion applied'); setSug(false); }}>Apply</button></div>
      </Sheet>
    </Page>
  );
}

function FlexSheet({ open, onClose, plan }: { open: boolean; onClose: () => void; plan: PocketPlan }) {
  const { s, dispatch, toast } = useApp();
  const v = E.planSpent(s, plan);
  const [from, setFrom] = useState(plan.allocations[2]?.categoryId ?? plan.allocations[0].categoryId);
  const [to, setTo] = useState(plan.allocations[0].categoryId);
  const [amt, setAmt] = useState(200_000);
  const [confirm, setConfirm] = useState(false);
  const fromRow = v.rows.find((r) => r.categoryId === from);
  const toRow = v.rows.find((r) => r.categoryId === to);
  const avail = fromRow ? fromRow.allocated - fromRow.spent : 0;
  const name = (id: string) => s.categories.find((c) => c.id === id)?.name;
  const lifestyle = s.categories.filter((c) => ['lifestyle', 'essential'].includes(c.group));
  const bad = from === to || amt <= 0 || amt > avail;
  return (
    <Sheet open={open} onClose={onClose} title="Pocket Flex">
      <p className="small muted" style={{ marginTop: -6 }}>Move unspent money between categories. Your total of <Money v={v.allocated} /> stays the same.</p>
      <div className="grid-2">
        <Field label="From" hint={<>Unspent: <Money v={avail} /></>}><select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{plan.allocations.map((a) => <option key={a.categoryId} value={a.categoryId}>{name(a.categoryId)}</option>)}</select></Field>
        <Field label="To"><select className="input" value={to} onChange={(e) => setTo(e.target.value)}>{lifestyle.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Amount"><AmountInput value={amt} onChange={setAmt} /></Field>
      <div className="card flat" style={{ marginBottom: 14 }}>
        <div className="kv small"><span className="k">{name(from)}</span><span className="v"><Money v={fromRow?.allocated ?? 0} compact /> → <Money v={(fromRow?.allocated ?? 0) - amt} compact /></span></div>
        <div className="kv small"><span className="k">{name(to)}</span><span className="v"><Money v={toRow?.allocated ?? 0} compact /> → <Money v={(toRow?.allocated ?? 0) + amt} compact /></span></div>
        <div className="kv small total"><span>Plan total</span><span className="v"><Money v={v.allocated} compact /> (unchanged)</span></div>
      </div>
      {amt > avail && <div className="note warn" style={{ marginBottom: 12 }}>Only <Money v={avail} /> is unspent in {name(from)}.</div>}
      <button className="btn primary block" disabled={bad} onClick={() => setConfirm(true)}>Move <Money v={amt} /></button>
      <Confirm open={confirm} onClose={() => setConfirm(false)} title="Confirm move" confirm="Move it" body={<>Move <b><Money v={amt} /></b> from {name(from)} to {name(to)} in “{plan.name}”?</>}
        onConfirm={() => { dispatch({ type: 'flex', planId: plan.id, from, to, amount: amt }); toast(`Moved to ${name(to)}`); onClose(); }} />
    </Sheet>
  );
}

export function Goals() {
  const { s, dispatch, toast } = useApp();
  const [g, setG] = useState<Goal | null>(null);
  const [amt, setAmt] = useState(500_000);
  const [from, setFrom] = useState('bca');
  return (
    <Page title="Goals" back sub="Long-term savings. Monthly set-asides are reserved in Safe-to-Spend until you make them.">
      {s.goals.length === 0 && <Empty icon="target" title="No goals yet" body="An emergency fund of 3–6 months of spending is a common first goal." />}
      <div className="grid grid-auto">
        {s.goals.map((goal) => {
          const left = goal.target - goal.saved;
          const months = goal.monthly ? Math.ceil(left / goal.monthly) : Infinity;
          const d = new Date(s.today + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + (Number.isFinite(months) ? months : 0));
          const est = d.toISOString().slice(0, 10);
          const late = est > goal.targetDate;
          return (
            <div className="card" key={goal.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><div><div style={{ fontWeight: 500 }}>{goal.name}</div><div className="xs muted">{goal.kind}{goal.accountId ? ` · in ${accName(s, goal.accountId)}` : ''}</div></div><div style={{ textAlign: 'right' }}><div style={{ fontWeight: 600 }}>{Math.round((goal.saved / goal.target) * 100)}%</div></div></div>
              <div style={{ margin: '12px 0 8px' }}><Bar value={goal.saved} max={goal.target} positive /></div>
              <div className="kv small"><span className="k">Saved</span><span className="v"><Money v={goal.saved} /> of <Money v={goal.target} compact /></span></div>
              <div className="kv small"><span className="k">This pay cycle</span><span className="v"><Money v={goal.contributedThisCycle} compact /> of <Money v={goal.monthly} compact /></span></div>
              <div className="kv small"><span className="k">Estimated completion</span><span className={`v ${late ? 'warn' : ''}`}>{left <= 0 ? 'Done' : fmtDate(est, { month: 'short', year: 'numeric' })} {late && `(target ${fmtDate(goal.targetDate, { month: 'short', year: 'numeric' })})`}</span></div>
              <button className="btn sm block" style={{ marginTop: 10 }} onClick={() => { setG(goal); setAmt(Math.max(0, goal.monthly - goal.contributedThisCycle) || 500_000); }}>Add money</button>
            </div>
          );
        })}
      </div>
      <Sheet open={!!g} onClose={() => setG(null)} title={`Add to ${g?.name ?? ''}`}>
        <Field label="Amount"><AmountInput key={g?.id} value={amt} onChange={setAmt} /></Field>
        <Field label="From"><select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>{s.accounts.filter(E.isLiquid).map((a) => <option key={a.id} value={a.id}>{a.name} · Rp {new Intl.NumberFormat('id-ID').format(E.balance(s, a.id))}</option>)}</select></Field>
        <div className="note" style={{ marginBottom: 12 }}><Icon name="swap" size={16} />Recorded as a transfer to {accName(s, g?.accountId ?? 'savings')}: not spending.</div>
        <button className="btn primary block" disabled={!amt} onClick={() => { dispatch({ type: 'goalContribute', opId: opId(), goalId: g!.id, amount: amt, fromAccount: from }); toast('Saved toward goal'); setG(null); }}>Move <Money v={amt} /></button>
      </Sheet>
    </Page>
  );
}
