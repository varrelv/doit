import { useRef, useState } from 'react';
import { Icon } from '@doit/ui/icons';

/**
 * Call-screen style choice: the thumb starts in the middle. Drag left past the halfway mark for an
 * expense, right for income. Also works by tapping either end, or ← / → on the keyboard.
 */
export function SwipeChoice({ onChoose }: { onChoose: (income: boolean) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; max: number } | null>(null);
  const [dx, setDx] = useState(0);
  const [max, setMax] = useState(1);
  const [hint, setHint] = useState(false);
  const moved = useRef(false);
  const pick = (income: boolean) => { setDx(income ? max : -max); setTimeout(() => onChoose(income), 160); };
  const k = Math.max(-1, Math.min(1, dx / max)); // −1 expense … +1 income

  return (
    <>
    <div ref={track} className={`swipe ${hint ? 'nudge' : ''}`} onAnimationEnd={() => {}} style={{ ['--k' as string]: k }}>
      <button type="button" className="swipe-end neg" onClick={() => pick(false)} tabIndex={-1} aria-label="Expense">
        <span className="swipe-mark" aria-hidden>−</span><span className="swipe-word">Expense</span>
      </button>
      <button type="button" className="swipe-end pos" onClick={() => pick(true)} tabIndex={-1} aria-label="Income">
        <span className="swipe-word">Income</span><span className="swipe-mark" aria-hidden>+</span>
      </button>
      <button
        type="button" autoFocus className={`swipe-thumb ${k < -0.15 ? 'out' : k > 0.15 ? 'in' : ''}`}
        aria-label="Expense or income? Press left arrow for expense, right arrow for income"
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? 'none' : undefined }}
        onKeyDown={(e) => { if (e.key === 'ArrowLeft') pick(false); if (e.key === 'ArrowRight') pick(true); }}
        onPointerDown={(e) => {
          const r = track.current!.getBoundingClientRect();
          const m = r.width / 2 - 30; setMax(m);
          start.current = { x: e.clientX - dx, max: m }; moved.current = false;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => { if (start.current && Math.abs(e.clientX - start.current.x - dx) > 3) moved.current = true; if (start.current) setDx(Math.max(-start.current.max, Math.min(start.current.max, e.clientX - start.current.x))); }}
        onPointerUp={() => {
          const s = start.current; start.current = null;
          if (!s) return;
          if (dx < -s.max * 0.55) pick(false); else if (dx > s.max * 0.55) pick(true); else setDx(0);
        }}
        onPointerCancel={() => { start.current = null; setDx(0); }}
        onClick={() => { if (!moved.current) setHint(true); moved.current = false; }}
      >
        {k < -0.15 ? <span className="swipe-sign">−</span> : k > 0.15 ? <span className="swipe-sign">+</span> : <span className="swipe-grip" aria-hidden><Icon name="left" size={14} /><Icon name="right" size={14} /></span>}
      </button>
    </div>
    <p className="swipe-hint" role="status">{hint ? 'Drag the dot, or tap Expense or Income.' : ''}</p>
    </>
  );
}
