import { useLayoutEffect, useRef, useState } from 'react';
import { Icon, accountIcon } from '@doit/ui/icons';
import { E, s, idr, currentBalance, balanceAccounts } from './data';

/* The balance card, opened: it becomes a stack of the accounts behind it.
   stack → tap → fan (every account, overlapped like a wallet) → tap one → its details, editable.
   Each card wears its account's own colour and icon. Edits live in this preview's memory only. */

type Edit = { name?: string; color?: string; icon?: string };
type Mode = { k: 'stack' } | { k: 'fan' } | { k: 'card'; id: string };

const accounts = s.accounts.filter((a) => a.active);
// Accounts that make up the Balance first, then the rest (cards, loans, investments, assets).
const order = [...balanceAccounts, ...accounts.filter((a) => !balanceAccounts.includes(a))];
const SWATCH = ['#1f4e9a', '#d9a43b', '#00a5cf', '#3f6f5a', '#7a2b2b', '#26365c', '#8a6a52', '#c81f4a', '#555555'];
const ICONS = ['bank', 'cash', 'phone', 'card', 'piggy', 'trend', 'car', 'receipt', 'wallet', 'store'];

/* Black or white type, whichever reads better on the account's colour. */
function inkOn(hex: string) {
  const h = hex.length === 4 ? hex.replace(/\w/g, (c) => c + c).slice(1) : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (1.05 / (L + 0.05)) >= 4.5 ? '#ffffff' : '#0b0b0b';
}

const STRIP = 62; // how much of each card shows when fanned out
const PEEK = 12; // how much each card behind peeks out in the stack

export function CardStack() {
  const [mode, setMode] = useState<Mode>({ k: 'stack' });
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const H = Math.round(Math.min(w, 420) / 1.586);
  const view = (a: (typeof order)[number]) => ({ ...a, name: edits[a.id]?.name ?? a.name, color: edits[a.id]?.color ?? a.color, icon: edits[a.id]?.icon ?? accountIcon[a.type] });
  const n = order.length;

  // Where each card sits. Index 0 is the Balance card; 1… are the accounts.
  const place = (i: number) => {
    if (mode.k === 'stack') {
      // The Balance card in front; the first three accounts peek out above it, each a little smaller.
      if (i === 0) return { y: PEEK * 3, s: 1, z: n + 1, o: 1 };
      const depth = Math.min(i, 3);
      return { y: PEEK * (3 - depth), s: 1 - depth * 0.05, z: n - i, o: i <= 3 ? 1 : 0 };
    }
    if (mode.k === 'fan') return { y: i * STRIP, s: 1, z: i, o: 1 };
    // One card open: it goes to the top; the rest tuck away beneath it.
    const sel = order.findIndex((a) => a.id === mode.id) + 1;
    if (i === sel) return { y: 0, s: 1, z: n + 2, o: 1 };
    return { y: 14, s: 0.94, z: 0, o: 0 };
  };
  const height = mode.k === 'stack' ? PEEK * 3 + H : mode.k === 'fan' ? n * STRIP + H : H;
  const open = mode.k === 'card' ? order.find((a) => a.id === mode.id) : undefined;

  return (
    <section aria-label="Accounts" style={{ marginTop: 14 }}>
      <div ref={box} className="stack" style={{ height }}>
        {/* The Balance card (front of the stack) */}
        <Card i={0} p={place(0)} H={H} color="#c8204a" grad
          label={mode.k === 'stack' ? `Balance ${idr(currentBalance)}, ${order.length} accounts. Show accounts` : mode.k === 'fan' ? 'Collapse accounts' : 'Back to accounts'}
          onClick={() => setMode(mode.k === 'stack' ? { k: 'fan' } : mode.k === 'fan' ? { k: 'stack' } : { k: 'fan' })}
          hidden={mode.k === 'card'}>
          <span className="sc-top"><span>Balance</span>{mode.k === 'fan' && <span className="num sc-amt">{idr(currentBalance)}</span>}</span>
          {mode.k === 'stack' && <span className="sc-big num">{idr(currentBalance)}</span>}
          <span className="sc-foot">{order.length} accounts{mode.k === 'stack' ? ' · tap to see them' : ''}</span>
        </Card>
        {order.map((a0, k) => {
          const a = view(a0), i = k + 1, b = E.balance(s, a.id);
          return (
            <Card key={a.id} i={i} p={place(i)} H={H} color={a.color}
              label={`${a.name}, ${b < 0 ? 'minus ' : ''}${idr(Math.abs(b))}. ${mode.k === 'card' ? 'Close details' : 'Show details'}`}
              hidden={mode.k === 'stack' || (mode.k === 'card' && mode.id !== a.id)}
              onClick={() => setMode(mode.k === 'card' ? { k: 'fan' } : { k: 'card', id: a.id })}>
              <span className="sc-top"><span className="sc-name"><Icon name={a.icon} size={20} />{a.name}</span><span className={`num sc-amt`}>{b < 0 ? '−' : ''}{idr(Math.abs(b))}</span></span>
              <span className="sc-foot">{a.institution}{a.mask ? ` · ${a.mask}` : ''}</span>
            </Card>
          );
        })}
      </div>
      {open && <Details a={view(open)} edit={edits[open.id] ?? {}} onSave={(e) => setEdits({ ...edits, [open.id]: e })} onClose={() => setMode({ k: 'fan' })} />}
    </section>
  );
}

function Card({ i, p, H, color, grad, label, onClick, hidden, children }: { i: number; p: { y: number; s: number; z: number; o: number }; H: number; color: string; grad?: boolean; label: string; onClick: () => void; hidden?: boolean; children: React.ReactNode }) {
  const ink = grad ? '#ffffff' : inkOn(color);
  return (
    <button type="button" className={`sc ${grad ? 'sc-balance' : ''}`} aria-label={label} onClick={onClick} tabIndex={hidden ? -1 : 0} aria-hidden={hidden || undefined}
      style={{ height: H, zIndex: p.z, opacity: p.o, transform: `translateY(${p.y}px) scale(${p.s})`, background: grad ? undefined : color, color: ink, pointerEvents: p.o ? undefined : 'none', ['--i' as string]: i }}>
      {children}
    </button>
  );
}

function Details({ a, edit, onSave, onClose }: { a: { id: string; name: string; color: string; icon: string; institution: string; type: string; mask?: string; notes?: string; restricted?: boolean; estimated?: boolean }; edit: Edit; onSave: (e: Edit) => void; onClose: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(a.name);
  const [color, setColor] = useState(a.color);
  const [icon, setIcon] = useState(a.icon);
  const b = E.balance(s, a.id);
  const TYPE: Record<string, string> = { bank: 'Bank account', cash: 'Cash', ewallet: 'E-wallet', credit_card: 'Credit card', savings: 'Savings', investment: 'Investment', asset: 'Asset', liability: 'Pay later' };
  void edit;
  return (
    <div className="sc-details">
      {!editing ? (
        <>
          <dl>
            <div><dt>Balance</dt><dd className={`num ${b < 0 ? 'neg' : ''}`}>{b < 0 ? '−' : ''}{idr(Math.abs(b))}</dd></div>
            <div><dt>Type</dt><dd>{TYPE[a.type] ?? a.type}</dd></div>
            <div><dt>Institution</dt><dd>{a.institution}</dd></div>
            {a.mask && <div><dt>Number</dt><dd className="num">{a.mask}</dd></div>}
            <div><dt>In Balance</dt><dd>{balanceAccounts.some((x) => x.id === a.id) ? 'Yes' : 'No'}</dd></div>
            {(a.restricted || a.estimated) && <div><dt>Note</dt><dd>{a.restricted ? 'Locked' : 'Estimated value'}</dd></div>}
          </dl>
          {a.notes && <p className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>{a.notes}</p>}
          <div className="sc-acts">
            <button type="button" className="btn" onClick={() => setEditing(true)}>Edit</button>
            <button type="button" className="btn ghost" onClick={onClose}>Done</button>
          </div>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); onSave({ name: name.trim() || a.name, color, icon }); setEditing(false); }}>
          <label className="sc-field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /></label>
          <fieldset className="sc-field"><legend>Colour</legend>
            <div className="sc-swatches">{[...new Set([a.color, ...SWATCH])].map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
          </fieldset>
          <fieldset className="sc-field"><legend>Icon</legend>
            <div className="sc-icons">{ICONS.map((ic) => <button key={ic} type="button" aria-label={`Icon ${ic}`} aria-pressed={icon === ic} onClick={() => setIcon(ic)}><Icon name={ic} size={22} /></button>)}</div>
          </fieldset>
          <div className="sc-acts">
            <button type="submit" className="btn">Save</button>
            <button type="button" className="btn ghost" onClick={() => { setName(a.name); setColor(a.color); setIcon(a.icon); setEditing(false); }}>Cancel</button>
          </div>
          <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>Preview: changes last until you reload.</p>
        </form>
      )}
    </div>
  );
}
