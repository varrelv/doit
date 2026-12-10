import { useState } from 'react';
import { useApp } from '../state/store';
import { uid } from '../state/reducer';
import * as E from '../domain/engine';
import type { WishlistItem, WishStatus } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Bar, Sheet, Field, AmountInput, Seg, Empty, fmtDate, Confirm } from '../ui/kit';

const STATUS: Record<WishStatus, { label: string; tone: string }> = {
  considering: { label: 'Considering', tone: '' }, saving: { label: 'Saving', tone: 'info' }, ready: { label: 'Ready to buy', tone: 'good' }, purchased: { label: 'Purchased', tone: '' },
};

function timeline(w: WishlistItem, today: string) {
  const left = w.price - w.saved;
  if (left <= 0) return { months: 0, date: today, text: 'Fully saved' };
  if (!w.monthly) return { months: Infinity, date: '', text: 'No monthly amount set' };
  const months = Math.ceil(left / w.monthly);
  const d = new Date(today + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + months);
  const date = d.toISOString().slice(0, 10);
  return { months, date, text: `${months} month${months > 1 ? 's' : ''} at Rp ${new Intl.NumberFormat('id-ID').format(w.monthly)}/mo → ${fmtDate(date, { month: 'short', year: 'numeric' })}` };
}

export default function Wishlist() {
  const { s } = useApp();
  const [tab, setTab] = useState<'active' | 'purchased'>('active');
  const [adding, setAdding] = useState(false);
  const [sel, setSel] = useState<WishlistItem | null>(null);
  const items = s.wishlist.filter((w) => (tab === 'active' ? w.status !== 'purchased' : w.status === 'purchased'));
  const active = s.wishlist.filter((w) => w.status !== 'purchased');
  const total = active.reduce((a, w) => a + w.price, 0);
  const saved = active.reduce((a, w) => a + w.saved, 0);
  return (
    <Page title="Wishlist" sub="Plan the things you want, without guilt and without surprises." actions={<button className="icon-btn" aria-label="Add item" onClick={() => setAdding(true)}><Icon name="plus" /></button>}>
      <div className="card" style={{ marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}><span className="small muted">Set aside for {active.length} things</span><span className="small"><Money v={saved} compact /> of <Money v={total} compact /></span></div>
        <div style={{ marginTop: 8 }}><Bar value={saved} max={total} /></div>
      </div>
      <Seg label="Wishlist" value={tab} onChange={setTab} options={[{ value: 'active', label: `Planning (${active.length})` }, { value: 'purchased', label: 'Purchased' }]} />
      {items.length === 0 ? <Empty icon="wish" title={tab === 'active' ? 'Nothing on your list' : 'Nothing purchased yet'} body="Add something you're thinking about. doit shows how long it takes to save and what it does to your Safe-to-Spend." action={tab === 'active' ? <button className="btn primary" onClick={() => setAdding(true)}>Add an item</button> : undefined} /> : (
        <div className="grid grid-auto" style={{ marginTop: 12 }}>
          {items.map((w) => {
            const tl = timeline(w, s.today);
            return (
              <button key={w.id} className="card link" style={{ textAlign: 'left', display: 'flex', gap: 14 }} onClick={() => setSel(w)}>
                <div className="wish-img" aria-hidden="true">{w.image}</div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span style={{ fontWeight: 500 }}>{w.name}</span><span className={`badge ${STATUS[w.status].tone}`}>{STATUS[w.status].label}</span></div>
                  <div className="small muted"><Money v={w.price} /> · {w.category} · {w.priority} priority</div>
                  {w.status !== 'purchased' && <><div style={{ margin: '8px 0 4px' }}><Bar value={w.saved} max={w.price} positive /></div><div className="xs faint"><Money v={w.saved} /> saved · {tl.text}</div></>}
                </div>
              </button>
            );
          })}
        </div>
      )}
      <AddWish open={adding} onClose={() => setAdding(false)} />
      {sel && <WishDetail w={s.wishlist.find((x) => x.id === sel.id)!} onClose={() => setSel(null)} />}
    </Page>
  );
}

function WishDetail({ w, onClose }: { w: WishlistItem; onClose: () => void }) {
  const { s, dispatch, toast, openCapture } = useApp();
  const [amt, setAmt] = useState(0);
  const [buy, setBuy] = useState(false);
  const sts = E.safeToSpend(s);
  const left = w.price - w.saved;
  const tl = timeline(w, s.today);
  const late = tl.date && w.desiredDate && tl.date > w.desiredDate;
  return (
    <Sheet open onClose={onClose} title={w.name}>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
        <div className="wish-img" style={{ width: 72, height: 72, fontSize: 36 }}>{w.image}</div>
        <div><div style={{ fontSize: 22, fontWeight: 600 }}><Money v={w.price} /></div><div className="small muted">Wanted by {fmtDate(w.desiredDate, { day: 'numeric', month: 'long', year: 'numeric' })}{w.url && <> · <a href={w.url} target="_blank" rel="noreferrer" className="good">link</a></>}</div></div>
      </div>
      <div className="card flat">
        <div className="kv"><span className="k">Saved so far</span><span className="v"><Money v={w.saved} /></span></div>
        <div className="kv"><span className="k">Still needed</span><span className="v"><Money v={Math.max(0, left)} /></span></div>
        <div className="kv"><span className="k">Estimated timeline</span><span className={`v ${late ? 'warn' : ''}`}>{tl.text}</span></div>
        <div className="kv"><span className="k">If you bought it today</span><span className="v">Safe-to-Spend <Money v={sts.result} compact /> → <Money v={sts.result - Math.max(0, left)} compact /></span></div>
        <div className="kv"><span className="k">Effect on goals</span><span className="v small">{w.monthly ? <>Saving <Money v={w.monthly} compact />/mo is {Math.round((w.monthly / Math.max(1, sts.result)) * 100)}% of today's free money</> : 'None planned'}</span></div>
      </div>
      {late && <div className="note warn" style={{ marginTop: 10 }}><Icon name="clock" size={16} /> At this pace you'll be ready after your target date. Raising the monthly amount or moving the date both work.</div>}
      {w.status !== 'purchased' && (
        <>
          <div className="section" style={{ marginTop: 18 }}><h2 style={{ fontSize: 17 }}>Set money aside</h2></div>
          <div style={{ display: 'flex', gap: 8 }}><div style={{ flex: 1 }}><AmountInput value={amt} onChange={setAmt} /></div><button className="btn primary" disabled={!amt} onClick={() => { dispatch({ type: 'wishSave', id: w.id, amount: amt }); toast('Added to savings'); setAmt(0); }}>Add</button></div>
          <div className="xs faint" style={{ marginTop: 6 }}>This earmarks money for the item; move it to a savings account from Goals if you want it kept apart.</div>
          <div className="grid-2" style={{ marginTop: 16 }}>
            {w.status === 'considering' ? <button className="btn" onClick={() => dispatch({ type: 'wishStatus', id: w.id, status: 'saving' })}>Start saving</button> : <button className="btn" onClick={() => dispatch({ type: 'wishStatus', id: w.id, status: 'considering' })}>Back to considering</button>}
            <button className="btn primary" onClick={() => setBuy(true)}>I bought it</button>
          </div>
        </>
      )}
      <Confirm open={buy} onClose={() => setBuy(false)} title="Mark as purchased?" confirm="Mark purchased & log expense"
        body={<>We'll move it to Purchased and open Capture with <b>Rp {new Intl.NumberFormat('id-ID').format(w.price)}</b> pre-filled so you can record the actual payment. Nothing is recorded until you save it.</>}
        onConfirm={() => { dispatch({ type: 'wishStatus', id: w.id, status: 'purchased' }); onClose(); openCapture('text', { text: `${w.name} ${w.price}` }); }} />
    </Sheet>
  );
}

function AddWish({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { s, dispatch, toast } = useApp();
  const [name, setName] = useState('');
  const [price, setPrice] = useState(0);
  const [monthly, setMonthly] = useState(0);
  const [url, setUrl] = useState('');
  const [date, setDate] = useState(E.addDays(s.today, 90));
  const [cat, setCat] = useState('Gadgets');
  const [pri, setPri] = useState<'low' | 'medium' | 'high'>('medium');
  return (
    <Sheet open={open} onClose={onClose} title="Add to wishlist">
      <Field label="What is it?"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Sony WH-1000XM6" /></Field>
      <div className="grid-2">
        <Field label="Estimated price"><AmountInput value={price} onChange={setPrice} /></Field>
        <Field label="Save per month"><AmountInput value={monthly} onChange={setMonthly} /></Field>
      </div>
      <div className="grid-2">
        <Field label="Category"><select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>{['Gadgets', 'Fashion', 'Furniture', 'Experiences', 'Other'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Want it by"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
      <Field label="Priority"><Seg label="Priority" value={pri} onChange={setPri} options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} /></Field>
      <Field label="Link (optional)"><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" inputMode="url" /></Field>
      <button className="btn primary block" disabled={!name || !price} onClick={() => {
        dispatch({ type: 'addWish', item: { id: uid('w'), name, price, saved: 0, monthly, url: url || undefined, desiredDate: date, category: cat, priority: pri, status: 'considering', image: ({ Gadgets: '📱', Fashion: '👗', Furniture: '🛋️', Experiences: '🎟️', Other: '✨' } as Record<string, string>)[cat] } });
        toast('Added to wishlist'); onClose(); setName(''); setPrice(0); setMonthly(0);
      }}>Add</button>
    </Sheet>
  );
}
