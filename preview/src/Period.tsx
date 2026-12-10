import { useState } from 'react';
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover';
import { E, s } from './data';

/* One period control for every chart: a quiet glass pill that unfolds into the options. */

export type Period = 'week' | 'month' | 'half' | 'custom';
export type Range = { p: Period; from: string; to: string };

export const dayKey = (iso: string) => iso.slice(0, 10);
export const at = (d: string) => new Date(`${d}T12:00:00+07:00`);
export const today = dayKey(s.today);
const PRESETS: [Exclude<Period, 'custom'>, string][] = [['week', 'Last 7 days'], ['month', 'Last 4 weeks'], ['half', 'Last 6 months']];
const shortD = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' }).format(at(d));

export function preset(p: Exclude<Period, 'custom'>): Range {
  if (p === 'week') return { p, from: dayKey(E.addDays(today, -6)), to: today };
  if (p === 'month') return { p, from: dayKey(E.addDays(today, -27)), to: today };
  return { p, from: `${E.prevMonth(E.monthKey(today), 5)}-01`, to: today };
}
export const rangeLabel = (r: Range) => (r.p === 'custom' ? `${shortD(r.from)} – ${shortD(r.to)}` : PRESETS.find(([k]) => k === r.p)![1]);
export const usePeriod = (p: Exclude<Period, 'custom'> = 'week') => useState<Range>(() => preset(p));

const Chev = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="m5 9 7 7 7-7" /></svg>;
const Check = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 12.75 10.5 18.75 19.5 5.25" /></svg>;

export function PeriodPicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  return (
    <GlassPopover onOpenChange={(o) => { if (o) { setCustom(value.p === 'custom'); setFrom(value.from); setTo(value.to); } }}>
      <GlassPopoverTrigger className="period" aria-label={`Period: ${rangeLabel(value)}. Change`}>{rangeLabel(value)}<Chev /></GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="bottom" align="start" className="period-pop">
        {PRESETS.map(([k, l]) => (
          <GlassPopoverClose key={k} className="period-opt" aria-pressed={value.p === k} onClick={() => onChange(preset(k))}>{l}{value.p === k && <Check />}</GlassPopoverClose>
        ))}
        <button type="button" className="period-opt custom" aria-expanded={custom} aria-pressed={value.p === 'custom'} onClick={() => setCustom(true)}>Custom range{value.p === 'custom' && <Check />}</button>
        {custom && (
          <div className="period-range">
            <label><span>From</span><input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
            <label><span>To</span><input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            <GlassPopoverClose variant="solid" onClick={() => onChange({ p: 'custom', from, to })}>Apply</GlassPopoverClose>
          </div>
        )}
      </GlassPopoverContent>
    </GlassPopover>
  );
}

/** A glass pill that picks one of a few options (filters). Same look as the period picker. */
export function GlassSelect<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { v: T; l: string; n?: number }[]; onChange: (v: T) => void }) {
  const cur = options.find((o) => o.v === value)!;
  return (
    <GlassPopover>
      <GlassPopoverTrigger className="period" aria-label={`${label}: ${cur.l}. Change`}>{cur.l}<Chev /></GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="bottom" align="start" className="period-pop">
        {options.map((o) => (
          <GlassPopoverClose key={o.v} className="period-opt" aria-pressed={o.v === value} disabled={o.n === 0} onClick={() => onChange(o.v)}>
            <span>{o.l}{o.n !== undefined && <span className="muted" style={{ fontWeight: 400 }}> · {o.n}</span>}</span>{o.v === value && <Check />}
          </GlassPopoverClose>
        ))}
      </GlassPopoverContent>
    </GlassPopover>
  );
}
