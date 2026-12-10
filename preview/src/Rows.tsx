import { createContext, useContext, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@doit/ui/icons';
import type { Transaction } from '@doit/domain/types';
import { Sheet } from './Sheet';
import { GlassCard } from '@/components/liquid-glass';

/* Every list row in doit is a SwipeRow:
   tap → details · swipe left → Edit · swipe right → Delete (always confirmed) · long-press → select several.
   Keyboard: Tab onto Edit / Delete slides them into view; Shift+F10 or the context-menu key starts selecting.
   Details, editing, delete confirmation and the selection bar all live in RowsHost, so every list behaves the same. */

export type Details = {
  title: string;
  icon?: string;
  amount?: ReactNode;
  fields?: [string, ReactNode][];
  /** Open straight in edit mode. */
  edit?: boolean;
  onRename?: (name: string) => void;
};
type Ctx = {
  details: (d: Details) => void; tx: (t: Transaction) => void;
  selecting: boolean; selected: Set<string>; toggle: (id: string, label: string) => void; startSelect: (id: string, label: string) => void;
  deleted: Set<string>; askDelete: (items: { id: string; label: string }[]) => void;
};
const RowsCtx = createContext<Ctx>({ details: () => {}, tx: () => {}, selecting: false, selected: new Set(), toggle: () => {}, startSelect: () => {}, deleted: new Set(), askDelete: () => {} });
export const useRows = () => useContext(RowsCtx);

export function RowsHost({ onTx, children }: { onTx: (t: Transaction) => void; children: ReactNode }) {
  const [d, setD] = useState<Details | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Map<string, string>>(new Map());
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<{ id: string; label: string }[] | null>(null);
  const [undo, setUndo] = useState<string[] | null>(null);
  const toggle = (id: string, label: string) => setSelected((m) => { const n = new Map(m); if (n.has(id)) n.delete(id); else n.set(id, label); if (!n.size) setSelecting(false); return n; });
  const startSelect = (id: string, label: string) => { setSelecting(true); setSelected(new Map([[id, label]])); navigator.vibrate?.(10); };
  const stop = () => { setSelecting(false); setSelected(new Map()); };
  const doDelete = () => {
    const ids = confirm!.map((x) => x.id);
    setDeleted((s) => new Set([...s, ...ids])); setUndo(ids); setConfirm(null); stop();
    setTimeout(() => setUndo((u) => (u === ids ? null : u)), 6000);
  };
  const name = (items: { label: string }[]) => (items.length === 1 ? items[0].label.split(',')[0] : `${items.length} items`);
  return (
    <RowsCtx.Provider value={{ details: setD, tx: onTx, selecting, selected: new Set(selected.keys()), toggle, startSelect, deleted, askDelete: setConfirm }}>
      {children}
      {selecting && (
        <GlassCard className="sel-bar rounded-full" role="toolbar" aria-label="Selection">
          <span>{selected.size} selected</span>
          <button type="button" className="btn ghost" onClick={stop}>Cancel</button>
          <button type="button" className="btn danger" disabled={!selected.size} onClick={() => setConfirm([...selected].map(([id, label]) => ({ id, label })))}>Delete</button>
        </GlassCard>
      )}
      {undo && !selecting && (
        <GlassCard className="sel-bar rounded-full" role="status">
          <span>Deleted {undo.length === 1 ? '1 item' : `${undo.length} items`}.</span>
          <button type="button" className="btn ghost" onClick={() => { setDeleted((s) => { const n = new Set(s); undo.forEach((i) => n.delete(i)); return n; }); setUndo(null); }}>Undo</button>
        </GlassCard>
      )}
      {confirm && (
        <Sheet title={`Delete ${name(confirm)}?`} onClose={() => setConfirm(null)}>
          <p style={{ fontSize: 16, margin: '0 0 4px' }}>{confirm.length === 1 ? 'It will be removed from your records and from every total.' : 'They will be removed from your records and from every total.'}</p>
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>Preview: nothing is saved; reload brings it back.</p>
          <div className="sc-acts"><button type="button" className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button><button type="button" className="btn danger" onClick={doDelete}>Delete</button></div>
        </Sheet>
      )}
      {d && <Sheet title={d.edit ? `Edit ${d.title}` : d.title} onClose={() => setD(null)}><DetailsBody d={d} onDone={() => setD(null)} onEdit={() => setD({ ...d, edit: true })} /></Sheet>}
    </RowsCtx.Provider>
  );
}

function DetailsBody({ d, onDone, onEdit }: { d: Details; onDone: () => void; onEdit: () => void }) {
  const [name, setName] = useState(d.title);
  if (d.edit) return (
    <form onSubmit={(e) => { e.preventDefault(); d.onRename?.(name.trim() || d.title); onDone(); }}>
      <label className="sc-field"><span>Name</span><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></label>
      <div className="sc-acts"><button type="submit" className="btn">Save</button><button type="button" className="btn ghost" onClick={onDone}>Cancel</button></div>
      <p className="muted" style={{ fontSize: 13, margin: '10px 0 0' }}>Preview: changes last until you reload.</p>
    </form>
  );
  return (
    <>
      {(d.icon || d.amount) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '2px 0 14px' }}>
          {d.icon && <Icon name={d.icon} size={26} className="tx-ico" />}
          {d.amount && <span className="num" style={{ fontSize: 22, fontWeight: 700 }}>{d.amount}</span>}
        </div>
      )}
      {!!d.fields?.length && <dl className="sc-details" style={{ marginTop: 0 }}><div style={{ display: 'contents' }}>{d.fields.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</div></dl>}
      <div className="sc-acts"><button type="button" className="btn" onClick={onEdit}>Edit</button><button type="button" className="btn ghost" onClick={onDone}>Done</button></div>
    </>
  );
}

const ACT = 88; // width of the revealed action
const HOLD = 480; // ms for a long-press

export function SwipeRow({ id: given, label, onOpen, onEdit, className = '', children }: { id?: string; label: string; onOpen: () => void; onEdit: () => void; className?: string; children: ReactNode }) {
  const auto = useId();
  const id = given ?? auto;
  const { selecting, selected, toggle, startSelect, deleted, askDelete } = useRows();
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const g = useRef<{ x0: number; y0: number; base: number; moved: boolean; w: number } | null>(null);
  const hold = useRef<number>(0);
  const consumed = useRef(false); // the click that ends a drag or a long-press is not a tap
  if (deleted.has(id)) return null;
  const on = selected.has(id);
  const del = () => { setX(0); askDelete([{ id, label }]); };
  const edit = () => { setX(0); onEdit(); };
  return (
    <div className={`swr ${x !== 0 || drag ? 'open' : ''} ${selecting ? 'selecting' : ''}`}>
      <div className="swr-acts" aria-label="Row actions">
        <button type="button" className="del" onFocus={() => setX(ACT)} onBlur={() => setX(0)} onClick={del}><Icon name="trash" size={20} />Delete</button>
        <button type="button" className="edit" onFocus={() => setX(-ACT)} onBlur={() => setX(0)} onClick={edit}><Icon name="edit" size={20} />Edit</button>
      </div>
      <button type="button" className={`row tx swr-face ${className}`} aria-label={selecting ? `${label}. ${on ? 'Selected' : 'Not selected'}` : `${label}. Show details`} aria-pressed={selecting ? on : undefined}
        style={{ transform: `translateX(${x}px)`, transition: drag ? 'none' : undefined }}
        onPointerDown={(e) => {
          g.current = { x0: e.clientX, y0: e.clientY, base: x, moved: false, w: e.currentTarget.offsetWidth };
          if (!selecting) hold.current = window.setTimeout(() => { consumed.current = true; g.current = null; startSelect(id, label); }, HOLD);
        }}
        onPointerMove={(e) => {
          const s = g.current; if (!s) return;
          const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
          if (Math.abs(dx) > 8 || Math.abs(dy) > 8) clearTimeout(hold.current);
          if (selecting) return;
          if (!s.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { s.moved = true; setDrag(true); e.currentTarget.setPointerCapture(e.pointerId); }
          if (s.moved) setX(Math.max(-s.w * 0.7, Math.min(s.w * 0.7, s.base + dx)));
        }}
        onPointerUp={() => {
          clearTimeout(hold.current);
          const s = g.current; g.current = null; setDrag(false);
          if (!s?.moved) return;
          consumed.current = true;
          // A long swipe acts at once; a short one leaves the action showing.
          if (x <= -s.w * 0.45) return edit();
          if (x >= s.w * 0.45) return del();
          setX(x < -ACT / 2 ? -ACT : x > ACT / 2 ? ACT : 0);
        }}
        onPointerCancel={() => { clearTimeout(hold.current); g.current = null; setDrag(false); setX(0); }}
        onContextMenu={(e) => { e.preventDefault(); if (!selecting) startSelect(id, label); }}
        onClick={() => {
          if (consumed.current) { consumed.current = false; return; }
          if (selecting) return toggle(id, label);
          if (x !== 0) return setX(0);
          onOpen();
        }}>
        {selecting && <span className={`sel-dot ${on ? 'on' : ''}`} aria-hidden>{on && <Icon name="check" size={14} />}</span>}
        {children}
      </button>
    </div>
  );
}
