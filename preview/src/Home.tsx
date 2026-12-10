import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GlassButton } from '@/components/liquid-glass';
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover';
import { Icon } from '@doit/ui/icons';
import { Logo } from './Logo';
import { SwipeRow, useRows } from './Rows';
const shownBalance = new URLSearchParams(location.search).has('empty') ? 0 : currentBalance;
import { SwipeChoice } from './Swipe';
import { currentBalance, dayLabel, direction, iconFor, idr, recent, catOf, s } from './data';
import type { Transaction } from '@doit/domain/types';

/*
 * The balance card is ONE GlassButton that is always position:fixed. Every scroll frame, one
 * normalised value p (0 = full card, 1 = compact bar) is derived from scrollY and written straight
 * to its style (no React render). Its bottom edge falls exactly as fast as the list rises, so the
 * gap to the first row never changes while it shrinks; after that the list runs on underneath it.
 */
const HEADER = 64; // in-flow header height
const GAP_TOP = 4; // header → card
const H0 = 184, H1 = 60; // card height: full → compact
const TOP0 = HEADER + GAP_TOP, TOP1 = 10; // card top (below the safe area)
const SIDE0 = 16, SIDE1 = 22; // inset from the column edge
const R0 = 32, R1 = 30; // corner radius
const PAD0 = 24, PAD1 = 20;
const FS0 = 40, FS1 = 16; // amount size
const DIST = TOP0 + H0 - (TOP1 + H1); // scroll distance over which it morphs
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

function useMorph(card: React.RefObject<HTMLElement | null>, label: React.RefObject<HTMLElement | null>, amount: React.RefObject<HTMLElement | null>, bg: React.RefObject<HTMLElement | null>, onStep: (step: number) => void) {
  useLayoutEffect(() => {
    const el = card.current, lb = label.current, am = amount.current, sf = bg.current;
    if (!el || !lb || !am || !sf) return;
    let raf = 0, last = -1, colW = 0, safeTop = 0, amountW0 = 0;
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:env(safe-area-inset-top);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const measure = () => {
      const col = Math.min(560, window.innerWidth);
      colW = col;
      safeTop = probe.getBoundingClientRect().height;
      am.style.fontSize = `${FS0}px`;
      amountW0 = am.getBoundingClientRect().width;
      last = -1;
      frame();
    };
    const frame = () => {
      raf = 0;
      const p = Math.min(1, Math.max(0, window.scrollY / DIST));
      if (p === last) return;
      last = p;
      const side = lerp(SIDE0, SIDE1, p);
      const w = colW - 2 * side;
      const h = lerp(H0, H1, p);
      const pad = lerp(PAD0, PAD1, p);
      const left = (window.innerWidth - colW) / 2 + side;
      el.style.top = `${safeTop + lerp(TOP0, TOP1, p)}px`;
      el.style.left = `${left}px`;
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.borderRadius = `${lerp(R0, R1, p)}px`;
      // The red surface the glass bends sits exactly under the card, every frame, and fades as the card
      // becomes the bar, so the bar then bends the rows passing beneath it.
      sf.style.top = el.style.top; sf.style.left = el.style.left; sf.style.width = el.style.width; sf.style.height = el.style.height;
      sf.style.borderRadius = el.style.borderRadius;
      sf.style.opacity = `${1 - Math.min(1, Math.max(0, (p - 0.72) / 0.22))}`;
      el.dataset.compact = p > 0.98 ? 'true' : 'false';
      // Label: top-left → vertically centred on the left.
      lb.style.transform = `translate3d(${pad}px, ${lerp(pad - 2, (h - 20) / 2, p)}px, 0)`;
      // Amount: big, bottom-left → small, centred on the right. At rest it never runs past the card.
      const fs0 = Math.min(FS0, (FS0 * (colW - 2 * SIDE0 - 2 * PAD0)) / Math.max(1, amountW0));
      const fs = lerp(fs0, FS1, p);
      const lh = fs * 1.12;
      const aw = amountW0 * (fs / FS0);
      // Text over the green surface at rest, over the list once compact: it shifts with the morph.
      // The glass frosts up as it comes over the list, in 12 steps (a React update only when the step changes).
      onStep(Math.round(Math.min(1, Math.max(0, (p - 0.7) / 0.3)) * 12));
      el.style.setProperty('--card-fill', `${Math.round(lerp(12, 88, Math.min(1, Math.max(0, (p - 0.45) / 0.55))))}%`);

      const ink = Math.min(1, Math.max(0, (p - 0.74) / 0.2));
      el.style.setProperty('--card-ink-mix', `${Math.round(ink * 100)}%`);
      el.style.setProperty('--card-ink-k', `${ink}`);
      am.style.fontSize = `${fs}px`;
      am.style.transform = `translate3d(${lerp(pad, w - pad - aw, p)}px, ${lerp(h - pad - lh + 4, (h - lh) / 2, p)}px, 0)`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    measure();
    document.fonts?.ready.then(measure);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', measure);
    return () => { cancelAnimationFrame(raf); probe.remove(); removeEventListener('scroll', onScroll); removeEventListener('resize', measure); };
  }, [card, label, amount, bg, onStep]);
}

export type AddKind = 'receipt' | 'voice' | 'manual' | 'import';

// Let the menu's glass shrink back into the + before a sheet rises over it (the menu shuts in about 300 ms).
const later = (f: () => void) => setTimeout(f, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 320);

export function Home({ onOpenOverview, onAdd, onSettings, onOpenTx }: { onOpenOverview: (r: DOMRect) => void; onAdd: (k: AddKind, amount?: number, income?: boolean, cat?: string) => void; onSettings: () => void; onOpenTx: (t: Transaction) => void }) {
  useEffect(() => { document.title = 'doit — preview'; }, []);

  const groups: { day: string; items: Transaction[] }[] = [];
  // ?empty shows the first-use state (no transactions yet).
  const firstUse = new URLSearchParams(location.search).has('empty');
  for (const t of firstUse ? [] : recent) {
    const d = dayLabel(t.date);
    if (groups.at(-1)?.day !== d) groups.push({ day: d, items: [] });
    groups.at(-1)!.items.push(t);
  }

  return (
    <div style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <header className="col" style={{ height: HEADER, display: 'flex', alignItems: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 'inherit' }}><Logo size={30} /></h1>
        <div style={{ flex: 1 }} />
      </header>

      {/* Holds the card's place at rest. */}
      <div className="col" style={{ position: 'relative', height: GAP_TOP + H0 + 18 }}>
      </div>

      <BalanceCard onOpen={onOpenOverview} />

      <main className="col" style={{ paddingBottom: 'calc(120px + env(safe-area-inset-bottom))' }} aria-label="Recent transactions">
        <h2 className="sr">Recent transactions</h2>
        {firstUse && <div className="first-use"><p>No transactions yet.</p><p className="muted">Tap + to add one.</p></div>}
        {groups.map((g) => (
          <section key={g.day}>
            <div className="day"><span>{g.day}</span></div>
            {g.items.map((t) => <TxRow key={t.id} t={t} onOpen={() => onOpenTx(t)} />)}
          </section>
        ))}
        {!firstUse && <p className="muted" style={{ fontSize: 13, textAlign: 'center', padding: '24px 0 0' }}>Older activity is in the overview.</p>}
      </main>

      <div className="add-dock"><AddCard onAdd={onAdd} /></div>
    </div>
  );
}

/* A light, close shadow: the card sits on the page, it does not float over it. */
const CARD_OPTICS = { shadow: 0.35, shadowSoftness: 0.5, shadowOffset: 0.4 };

function BalanceCard({ onOpen }: { onOpen: (r: DOMRect) => void }) {
  const card = useRef<HTMLButtonElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const amount = useRef<HTMLSpanElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(0);
  useMorph(card, label, amount, bg, setStep);
  // Nearly clear over the green surface at rest; frosted enough to read over the list once compact.
  const tint = 0.08 + (0.84 - 0.08) * (step / 12);
  return (
    <>
    <div ref={bg} aria-hidden className="ambient-follow"><div className="ambient" /></div>
    <GlassButton
      ref={card}
      size="xl"
      pull={false}
      tint={tint}
      optics={CARD_OPTICS}
      aria-label={`Balance ${idr(shownBalance)}. Open overview`}
      onClick={() => card.current && onOpen(card.current.getBoundingClientRect())}
      className="balance-card !fixed z-30 !block !p-0 !text-left"
    >
      <span aria-hidden className="balance-face">
        <span ref={label} className="eyebrow balance-label">Balance</span>
        <span ref={amount} className="display num balance-amount">{idr(shownBalance)}</span>
      </span>
    </GlassButton>
    </>
  );
}

/* Icon stroke and amount weight are matched: a 2.25 stroke on a 22 px icon draws about 2.1 px, which is
   the stem of Helvetica Bold at 16 px. The name stays lighter, so the eye reads icon → amount as one weight. */
/* The round + is a Liquid Glass GlassPopover trigger: its glass morphs into this card.
   Row 1: type an amount (the quickest way in). Row 2: scan, voice and bulk upload, icons only. */
const USES = s.transactions.reduce((m, t) => (t.categoryId ? m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + 1) : m), new Map<string, number>());

export function AddCard({ onAdd }: { onAdd: (k: AddKind, amount?: number, income?: boolean, cat?: string) => void }) {
  const [open, setOpen] = useState(false);
  const [digits, setDigits] = useState('');
  const [income, setIncome] = useState(false);
  const [chosen, setChosen] = useState(false);
  const [cat, setCat] = useState<string>();
  const [picking, setPicking] = useState(false);
  // Most-used first, so the usual ones are in view without scrolling.
  const cats = s.categories.filter((c) => (income ? c.group === 'income' : c.group !== 'income')).sort((a, b) => (USES.get(b.id) ?? 0) - (USES.get(a.id) ?? 0));
  const picked = cat ? catOf(cat) : undefined;
  const amount = Number(digits || 0);
  const go = (k: AddKind, v?: number) => { setOpen(false); later(() => onAdd(k, v, income, cat)); };
  return (
    <GlassPopover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setTimeout(() => { setDigits(''); setIncome(false); setChosen(false); setCat(undefined); setPicking(false); }, 350); }}>
      <GlassPopoverTrigger aria-label="Add" className="add-plus"><Icon name="plus" size={26} /></GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="top" className="add-card">
        {!chosen ? <SwipeChoice onChoose={(inc) => { setIncome(inc); setChosen(true); setTimeout(() => document.getElementById('add-amount')?.focus(), 30); }} /> : <form className="add-amount" onSubmit={(e) => { e.preventDefault(); if (amount > 0) go('manual', amount); }}>
          <label className="sr" htmlFor="add-amount">Amount in rupiah</label>
          {/* Tap the sign to switch: − spending (default), + money in. */}
          <button type="button" className={`add-sign ${income ? 'pos' : 'neg'}`} aria-pressed={income} aria-label={income ? 'Income. Switch to expense' : 'Expense. Switch to income'} onClick={() => { setIncome(!income); setCat(undefined); }}>{income ? '+' : '−'}</button>
          <span className="add-rp" aria-hidden>Rp</span>
          <input
            id="add-amount" autoFocus inputMode="numeric" autoComplete="off" placeholder="0"
            value={amount ? amount.toLocaleString('id-ID') : ''}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13))}
            className="display num"
          />
          <button type="submit" className="add-next" aria-label={`Next: pick ${income ? 'source' : 'category'} and account`} disabled={!amount}><Icon name="right" size={22} /></button>
        </form>}
        {chosen && (
          <button type="button" className={`add-cat-row ${picked ? '' : 'empty'}`} aria-expanded={picking} aria-controls="add-cats" onClick={() => setPicking(!picking)}>
            <Icon name={picked?.icon ?? 'grid'} size={20} /><span>{picked ? picked.name : 'Category'}</span><Icon name="down" size={16} className="add-cat-caret" />
          </button>
        )}
        {chosen && <div id="add-cats" className={`add-cats ${picking ? 'open' : ''}`} role="listbox" aria-label="Category" aria-hidden={!picking}>
          <div>{cats.map((c) => (
            <button key={c.id} type="button" role="option" aria-selected={cat === c.id} tabIndex={picking ? 0 : -1}
              onClick={() => { setCat(c.id); setPicking(false); document.getElementById('add-amount')?.focus(); }}><Icon name={c.icon} size={22} /><span>{c.name}</span></button>
          ))}</div>
        </div>}
        {chosen && <div className="add-ways">
          <GlassPopoverClose aria-label="Scan receipt" title="Scan receipt" onClick={() => later(() => onAdd('receipt'))}><Icon name="camera" size={24} /></GlassPopoverClose>
          <GlassPopoverClose aria-label="Say it" title="Say it" onClick={() => later(() => onAdd('voice'))}><Icon name="mic" size={24} /></GlassPopoverClose>
          <GlassPopoverClose aria-label="Import statements" title="Import statements" onClick={() => later(() => onAdd('import'))}><Icon name="upload" size={24} /></GlassPopoverClose>
        </div>}
      </GlassPopoverContent>
    </GlassPopover>
  );
}

export function TxRow({ t }: { t: Transaction; onOpen?: () => void }) {
  const { tx } = useRows();
  const dir = direction(t);
  const name = t.merchant ?? t.description;
  const cat = catOf(t.categoryId)?.name;
  const word = dir === 'in' ? 'Received' : dir === 'out' ? 'Spent' : 'Moved';
  const label = `${name}, ${cat ?? ''}, ${word} ${idr(t.idrAmount ?? t.amount)}${t.status === 'pending' ? ', pending' : ''}`;
  return (
    <SwipeRow id={t.id} label={label} onOpen={() => tx(t)} onEdit={() => tx(t)}>
      <Icon name={iconFor(t)} size={22} className="tx-ico" />
      <span className="t" style={{ flex: 1, minWidth: 0 }} title={cat}>{name}{t.status === 'pending' && <span className="pill" style={{ marginLeft: 8 }}>Pending</span>}</span>
      <span className={`num tx-amt ${dir === 'in' ? 'pos' : dir === 'out' ? 'neg' : 'muted'}`}>
        <span className="sr">{word} </span>{dir === 'in' ? '+' : dir === 'out' ? '−' : ''}{idr(t.idrAmount ?? t.amount)}
      </span>
    </SwipeRow>
  );
}
