import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Icon, accountIcon } from './icons';
import { fmtIDR, fmtMoney } from '../domain/money';
import { useApp } from '../state/store';
import type { Currency, DataState } from '../domain/types';

// ---------- formatting ----------
const tz = 'UTC'; // dates in mock data are already Asia/Jakarta local; render without shifting
export const fmtDate = (iso: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('id-ID', { ...o, timeZone: tz });
export const fmtDay = (iso: string) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtLong = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const fmtTime = (iso: string) => (iso.length > 10 ? iso.slice(11, 16) : '');
export function relDays(n: number) {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
export const pct = (a: number, b: number) => (b <= 0 ? 0 : Math.max(0, Math.min(100, Math.round((a / b) * 100))));

// ---------- money ----------
export function Money({ v, sign, compact, currency, className }: { v: number; sign?: boolean; compact?: boolean; currency?: Currency; className?: string }) {
  const text = currency && currency !== 'IDR' ? fmtMoney(v, currency) : fmtIDR(v, { sign, compact });
  return <span className={`money ${className ?? ''}`}><span className="money-v">{text}</span></span>;
}

// ---------- structure ----------
export function Page({ title, sub, back, actions, children }: { title: string; sub?: ReactNode; back?: string | boolean; actions?: ReactNode; children: ReactNode }) {
  const nav = useNavigate();
  return (
    <div>
      <div className="topbar">
        {back && <button className="icon-btn" aria-label="Back" onClick={() => (typeof back === 'string' ? nav(back) : nav(-1))}><Icon name="left" /></button>}
        <div className="spacer" />
        <SyncPill />
        {actions}
      </div>
      <h1 className="page-title">{title}</h1>
      {sub && <p className="page-sub">{sub}</p>}
      <OfflineBanner />
      {children}
    </div>
  );
}

export function SyncPill() {
  const { s, online } = useApp();
  if (!online) return <Link to="/devices" className="badge warn"><Icon name="offline" size={13} /> Offline{s.outbox ? ` · ${s.outbox} saved locally` : ''}</Link>;
  if (s.conflicts.length) return <Link to="/devices" className="badge info"><Icon name="sync" size={13} /> {s.conflicts.length} sync {s.conflicts.length > 1 ? 'conflicts' : 'conflict'}</Link>;
  if (s.outbox) return <Link to="/devices" className="badge info"><Icon name="sync" size={13} /> Syncing {s.outbox}</Link>;
  return <Link to="/devices" className="badge good" title="All changes synced"><Icon name="check" size={13} /> Synced</Link>;
}

export function OfflineBanner() {
  const { online, s } = useApp();
  if (online) return null;
  return <div className="banner" role="status"><Icon name="offline" size={18} /> You're offline. Everything still works and is saved on this device{s.outbox ? `; ${s.outbox} change${s.outbox > 1 ? 's' : ''} will sync when you reconnect` : ''}.</div>;
}

export function Section({ title, more, to, children }: { title: string; more?: string; to?: string; children?: ReactNode }) {
  return (
    <>
      <div className="section"><h2>{title}</h2>{to && <Link className="more" to={to}>{more ?? 'See all'}</Link>}</div>
      {children}
    </>
  );
}

export function Stat({ k, v, d, icon }: { k: ReactNode; v: ReactNode; d?: ReactNode; icon?: string }) {
  return <div className="card tight stat"><div className="k">{icon && <Icon name={icon} size={15} />}{k}</div><div className="v">{v}</div>{d && <div className="d">{d}</div>}</div>;
}

export function Bar({ value, max, tone, thin, positive }: { value: number; max: number; tone?: 'warn' | 'over'; thin?: boolean; positive?: boolean }) {
  const p = pct(value, max);
  const t = positive ? undefined : tone ?? (value > max ? 'over' : p >= 85 ? 'warn' : undefined);
  return <div className={`bar ${t ?? ''} ${thin ? 'thin' : ''}`} role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${p}%` }} /></div>;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="tablist" aria-label={label}>
      {options.map((o) => <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)} />;
}

export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} style={wide ? { maxWidth: 720 } : undefined}>
        <div className="grab mobile-only" />
        <div className="sheet-head"><h3>{title}</h3><button className="icon-btn plain" aria-label="Close" onClick={onClose}><Icon name="close" /></button></div>
        {children}
      </div>
    </div>
  );
}

/** Confirmation dialog for important or irreversible actions. */
export function Confirm({ open, title, body, confirm, danger, onConfirm, onClose }: { open: boolean; title: string; body: ReactNode; confirm: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="muted" style={{ marginBottom: 18 }}>{body}</div>
      <div className="grid-2"><button className="btn" onClick={onClose}>Cancel</button><button className={`btn ${danger ? 'danger' : 'primary'}`} onClick={() => { onConfirm(); onClose(); }}>{confirm}</button></div>
    </Sheet>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <span className="xs faint">{hint}</span>}</label>;
}

/** Amount input that accepts "75rb", "1,2jt", "1.250.000". Stores integer rupiah. */
export function AmountInput({ value, onChange, autoFocus }: { value: number; onChange: (n: number) => void; autoFocus?: boolean }) {
  const [txt, setTxt] = useState(value ? new Intl.NumberFormat('id-ID').format(value) : '');
  return (
    <div className="search" style={{ background: 'var(--surface)' }}>
      <span className="muted">Rp</span>
      <input inputMode="numeric" autoFocus={autoFocus} value={txt} aria-label="Amount in rupiah"
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, '');
          const n = digits ? Math.min(Number(digits), 999_999_999_999) : 0;
          setTxt(n ? new Intl.NumberFormat('id-ID').format(n) : '');
          onChange(n);
        }} />
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body: ReactNode; action?: ReactNode }) {
  return <div className="empty"><div className="art"><Icon name={icon} size={28} /></div><h3>{title}</h3><p style={{ margin: '0 0 16px' }}>{body}</p>{action}</div>;
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="skel" style={{ height: 180, borderRadius: 28, marginBottom: 14 }} />
      <div className="grid-2" style={{ marginBottom: 14 }}><div className="skel" style={{ height: 74 }} /><div className="skel" style={{ height: 74 }} /></div>
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skel" style={{ height: 52, marginBottom: 8 }} />)}
    </div>
  );
}

export function useCat(s: DataState) {
  return (id?: string) => s.categories.find((c) => c.id === id);
}
export function CatIcon({ s, id, size = 38 }: { s: DataState; id?: string; size?: number }) {
  const c = s.categories.find((x) => x.id === id);
  return <div className={`ico tint ${size < 34 ? 'sm' : ''}`} style={{ ['--c' as string]: c?.color ?? '#888' }}><Icon name={c?.icon ?? 'dots'} size={size < 34 ? 16 : 19} /></div>;
}
export function AccIcon({ s, id }: { s: DataState; id?: string }) {
  const a = s.accounts.find((x) => x.id === id);
  return <div className="ico tint" style={{ ['--c' as string]: a?.color ?? '#888' }}><Icon name={accountIcon[a?.type ?? 'bank']} size={19} /></div>;
}
export const accName = (s: DataState, id?: string) => s.accounts.find((a) => a.id === id)?.name ?? '—';

export function Proto({ children = 'Prototype · simulated' }: { children?: ReactNode }) {
  return <span className="proto">{children}</span>;
}

export function Explain({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 8 }}>
      <button className="btn ghost sm" style={{ paddingLeft: 0 }} onClick={() => setOpen(!open)} aria-expanded={open}><Icon name="info" size={15} /> How is this calculated?</button>
      {open && <div className="note" style={{ marginTop: 6 }}>{children}</div>}
    </div>
  );
}
