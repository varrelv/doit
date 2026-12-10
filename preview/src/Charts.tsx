import { useState, type ReactNode } from 'react';
import { E, s, idr, direction, catOf } from './data';
import { at, dayKey, PeriodPicker, rangeLabel, today, usePeriod, type Range } from './Period';

/* Small, quiet charts in plain SVG. Every chart carries its own period. */

const live = (t: (typeof s.transactions)[number]) => !t.deletedAt && t.status !== 'failed' && t.status !== 'cancelled';
const sumDir = (from: string, to: string, dir: 'in' | 'out') =>
  s.transactions.filter((t) => live(t) && direction(t) === dir && dayKey(t.date) >= from && dayKey(t.date) <= to).reduce((a, t) => a + (t.idrAmount ?? t.amount), 0);
const wd = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'Asia/Jakarta' });
const mon = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'Asia/Jakarta' });
const dm = new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'Asia/Jakarta' });

/* Buckets fit the span: days up to 2 weeks, weeks up to ~3 months, then months. */
function buckets({ from, to }: Range) {
  const days = Math.round((at(to).getTime() - at(from).getTime()) / 864e5) + 1;
  const step = days <= 14 ? 1 : days <= 92 ? 7 : 0;
  const out: { k: string; inc: number; out: number }[] = [];
  if (step) {
    // Count back from the end, so the last bucket always ends today (or on the chosen day).
    for (let b = to; b >= from; b = dayKey(E.addDays(b, -step))) {
      const a0 = dayKey(E.addDays(b, -(step - 1))), a = a0 < from ? from : a0;
      out.unshift({ k: step === 1 ? wd.format(at(a)) : `${dm.format(at(a))}–${dm.format(at(b))}`, inc: sumDir(a, b, 'in'), out: sumDir(a, b, 'out') });
    }
  } else {
    for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = E.prevMonth(m, -1)) {
      const a = `${m}-01` < from ? from : `${m}-01`, b = `${m}-31` > to ? to : `${m}-31`;
      out.push({ k: mon.format(at(`${m}-15`)), inc: sumDir(a, b, 'in'), out: sumDir(a, b, 'out') });
    }
  }
  return out.slice(-12);
}

const Figure = ({ label, v, cls, mark }: { label: string; v: string; cls: string; mark?: string }) => (
  <span><span className="muted" style={{ fontSize: 13, display: 'block' }}>{mark && <svg className={`key ${cls}`} width="14" height="8" aria-hidden><line x1="0" y1="4" x2="14" y2="4" stroke="currentColor" strokeWidth="2.5" strokeDasharray={mark === '−' ? '4 2' : undefined} /></svg>}{label}</span><span className={`num ${cls}`} style={{ fontWeight: 700, fontSize: 16 }}>{v}</span></span>
);

const asOf = `As of ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(at(today))}`;
type B = { k: string; inc: number; out: number };

/** Chart head: the question it answers, then its period. */
const Head = ({ title, r, setR }: { title: string; r: Range; setR: (r: Range) => void }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
    <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h3>
    <PeriodPicker value={r} onChange={setR} />
  </div>
);

/** The same numbers as a table, on demand (and the full path for screen readers). */
function Numbers({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  // Toggle and as-of share one line; the table gets the full width below.
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <button type="button" className="link-btn" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide numbers' : 'Show numbers'}</button>
        <span className="muted" style={{ fontSize: 13 }}>{asOf}</span>
      </div>
      {open && (
        <table className="numbers">
          <thead><tr>{head.map((h, i) => <th key={h} scope="col" style={{ textAlign: i ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => (j ? <td key={j} className="num">{v}</td> : <th key={j} scope="row">{v}</th>))}</tr>)}</tbody>
        </table>
      )}
    </div>
  );
}

/** Money in vs money out: two overlapping areas on one scale that starts at 0. */
export function FlowChart({ height = 110 }: { height?: number }) {
  const [r, setR] = usePeriod('week');
  const b = buckets(r);
  const max = Math.max(1, ...b.flatMap((x) => [x.inc, x.out]));
  const tin = b.reduce((a, x) => a + x.inc, 0), tout = b.reduce((a, x) => a + x.out, 0), net = tin - tout;
  // Fewer labels on long series, so they never crowd at phone width.
  const every = b.length > 7 ? Math.ceil(b.length / 6) : 1;
  return (
    <section aria-labelledby="flow-h">
      <Head title="Money in vs out" r={r} setR={setR} />
      <span id="flow-h" hidden>Money in vs out, {rangeLabel(r)}</span>
      <div style={{ display: 'flex', gap: 20, margin: '14px 0 12px' }}>
        <Figure label="In" mark="+" cls="pos" v={`+${idr(tin, { compact: true })}`} />
        <Figure label="Out" mark="−" cls="neg" v={`−${idr(tout, { compact: true })}`} />
        <span style={{ marginLeft: 'auto', textAlign: 'right' }}><Figure label="Net" cls={net >= 0 ? 'pos' : 'neg'} v={`${net >= 0 ? '+' : '−'}${idr(Math.abs(net), { compact: true })}`} /></span>
      </div>
      {!tin && !tout ? (
        <p className="muted" style={{ fontSize: 13, margin: 0, minHeight: height }}>Nothing came in or went out in this period. Try a longer period.</p>
      ) : (
        <>
          <Overlap b={b} max={max} height={height} label={`${rangeLabel(r)}: in ${idr(tin)}, out ${idr(tout)}, net ${net >= 0 ? 'plus' : 'minus'} ${idr(Math.abs(net))}. Use Show numbers for each ${b.length > 1 ? 'point' : 'value'}.`} />
          <div aria-hidden className="muted" style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 13 }}>
            {b.map((x, i) => <span key={x.k + i} style={{ whiteSpace: 'nowrap', visibility: i % every && i !== b.length - 1 ? 'hidden' : undefined, width: 0, display: 'flex', justifyContent: i === 0 ? 'flex-start' : i === b.length - 1 ? 'flex-end' : 'center' }}>{x.k}</span>)}
          </div>
        </>
      )}
      <Numbers head={['', 'In', 'Out']} rows={b.map((x) => [x.k, <span className="pos">+{idr(x.inc)}</span>, <span className="neg">−{idr(x.out)}</span>])} />
    </section>
  );
}

function Overlap({ b, max, height, label }: { b: B[]; max: number; height: number; label: string }) {
  const W = 300, H = 100, n = Math.max(1, b.length - 1);
  const [hot, setHot] = useState<number | null>(null);
  type P = readonly (readonly [number, number])[];
  const pts = (key: 'inc' | 'out'): P => b.map((x, i) => [(i / n) * W, H - (x[key] / max) * (H - 4)] as const);
  const line = (p: P) => p.map(([x, y], i) => (i ? `C${(p[i - 1][0] + x) / 2} ${p[i - 1][1]} ${(p[i - 1][0] + x) / 2} ${y} ${x} ${y}` : `M${x} ${y}`)).join(' ');
  const area = (p: P) => `${line(p)} L${W} ${H} L0 ${H} Z`;
  const pin = pts('inc'), pout = pts('out');
  const x = hot === null ? 0 : (hot / n) * 100;
  return (
    <div style={{ position: 'relative', paddingTop: 18 }} onMouseLeave={() => setHot(null)}>
      {/* Scale: the top line carries the largest value, the base is 0. */}
      <span className="muted num" aria-hidden style={{ position: 'absolute', right: 0, top: 0, fontSize: 13 }}>{idr(max, { compact: true })}</span>
      <svg role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: '100%', height, display: 'block', overflow: 'visible' }}>
        <line x1="0" y1="4" x2={W} y2="4" stroke="var(--line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
        <path d={area(pin)} fill="var(--pos)" fillOpacity="0.28" />
        <path d={area(pout)} fill="var(--neg)" fillOpacity="0.28" />
        <path d={line(pin)} fill="none" stroke="var(--pos)" strokeWidth="2.25" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <path d={line(pout)} fill="none" stroke="var(--neg)" strokeWidth="2.25" strokeDasharray="6 4" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        <line x1="0" y1={H} x2={W} y2={H} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
        {hot !== null && <line x1={(hot / n) * W} y1="0" x2={(hot / n) * W} y2={H} stroke="var(--ink)" strokeOpacity=".35" vectorEffect="non-scaling-stroke" />}
      </svg>
      {/* One hit area per point: hover or keyboard focus shows its values. */}
      <div style={{ position: 'absolute', inset: '18px 0 0 0', display: 'flex' }}>
        {b.map((p, i) => (
          <button key={p.k + i} type="button" className="chart-hit" aria-label={`${p.k}: in ${idr(p.inc)}, out ${idr(p.out)}`}
            onMouseEnter={() => setHot(i)} onFocus={() => setHot(i)} onBlur={() => setHot(null)} />
        ))}
      </div>
      {hot !== null && (
        <div className="chart-tip" role="status" style={{ left: `clamp(0px, calc(${x}% - 70px), calc(100% - 140px))` }}>
          <b>{b[hot].k}</b>
          <span className="pos">+{idr(b[hot].inc)}</span>
          <span className="neg">−{idr(b[hot].out)}</span>
        </div>
      )}
    </div>
  );
}

/* Spending is red: five reds that each keep 3:1 against the page (vars switch in dark mode); 'Other' is grey. */
const PAL = ['var(--ring1)', 'var(--ring2)', 'var(--ring3)', 'var(--ring4)', 'var(--ring5)'];

/** Where the money went in the chosen period: top four categories and the rest. */
export function CategoryRing() {
  const [r, setR] = usePeriod('month');
  const all = s.categories
    .map((c) => ({ name: c.name, v: E.spendingIn(s, r.from, r.to, (t) => t.categoryId === c.id) }))
    .filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const sum = all.reduce((a, c) => a + c.v, 0), total = sum || 1;
  const rest = all.slice(4).reduce((a, c) => a + c.v, 0);
  const parts = rest ? [...all.slice(0, 4), { name: 'Other', v: rest }] : all.slice(0, 4);
  const R = 52, C = 2 * Math.PI * R, GAP = parts.length > 1 ? 3 : 0;
  let off = 0;
  return (
    <div>
      <Head title="Where did it go?" r={r} setR={setR} />
      {!sum ? <p className="muted" style={{ fontSize: 13, margin: '14px 0 0' }}>No spending in this period. Try a longer period.</p> : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginTop: 14 }}>
          <svg width="140" height="140" viewBox="0 0 140 140" role="img" aria-label={`Spending by category, ${rangeLabel(r)}: ${parts.map((p) => `${p.name} ${Math.round((p.v / total) * 100)}%`).join(', ')}`} style={{ flex: 'none' }}>
            <g transform="rotate(-90 70 70)">
              {parts.map((p, i) => {
                const len = (p.v / total) * C;
                const el = <circle key={p.name} cx="70" cy="70" r={R} fill="none" stroke={PAL[i]} strokeWidth="14" strokeDasharray={`${Math.max(0, len - GAP)} ${C}`} strokeDashoffset={-off} />;
                off += len;
                return el;
              })}
            </g>
            <text x="70" y="66" textAnchor="middle" fontSize="13" fill="var(--muted)">Spent</text>
            <text x="70" y="86" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--ink)">{idr(sum, { compact: true })}</text>
          </svg>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: 1, minWidth: 0 }}>
            {parts.map((p, i) => (
              <li key={p.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0', fontSize: 13 }}>
                <i style={{ width: 8, height: 8, borderRadius: 9, background: PAL[i], flex: 'none' }} />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                <span className="num" style={{ fontWeight: 700 }}>{Math.round((p.v / total) * 100)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!sum && <Numbers head={['Category', 'Spent', 'Share']} rows={all.map((p) => [p.name, <span className="neg">−{idr(p.v)}</span>, `${Math.round((p.v / total) * 100)}%`])} />}
    </div>
  );
}
void catOf; void today;
