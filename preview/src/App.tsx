import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@doit/ui/icons';
import { Home, type AddKind } from './Home';
import { AddSheet, TxSheet } from './Sheets';
import type { Transaction } from '@doit/domain/types';
import { Overview } from './Overview';
import { Desktop, useWide } from './Desktop';
import { Sheet } from './Sheet';
import { RowsHost } from './Rows';
export { Sheet };
import { GlassSelect } from './Period';
import { s } from './data';

type Theme = 'system' | 'light' | 'dark';
const THEME_KEY = 'doit-preview-theme';

export function App() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(THEME_KEY) as Theme) || 'system');
  const [overview, setOverview] = useState<DOMRect | null>(null);
  const [sheet, setSheet] = useState<AddKind | 'settings' | null>(null);
  const [tx, setTx] = useState<Transaction | null>(null);
  const [amount, setAmount] = useState<number | undefined>();
  const [income, setIncome] = useState(false);
  const [cat, setCat] = useState<string>();

  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme; };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // While a full-screen layer is open, the page behind it does not scroll.
  // Keep the reader's place in the list: hiding overflow can reset the scroll, so put it back on close.
  const savedY = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (overview) { savedY.current = window.scrollY; document.body.style.overflow = 'hidden'; }
    else if (savedY.current !== null) { document.body.style.overflow = ''; window.scrollTo(0, savedY.current); savedY.current = null; }
  }, [overview]);

  const closeSheet = () => setSheet(null);
  const wide = useWide();
  const add = (k: AddKind, v?: number, inc?: boolean, c?: string) => { setAmount(v); setIncome(!!inc); setCat(c); setSheet(k); };

  return (
    <RowsHost onTx={(t) => setTx(t)}>
      {wide ? <Desktop onAdd={add} onSettings={() => setSheet('settings')} /> : <Home onOpenOverview={setOverview} onAdd={add} onSettings={() => setSheet('settings')} onOpenTx={setTx} />}
      {!wide && overview && <Overview from={overview} onClose={() => setOverview(null)} onSettings={() => setSheet('settings')} />}
      {sheet && sheet !== 'settings' && <AddSheet kind={sheet} amount={amount} income={income} cat={cat} onClose={closeSheet} Sheet={Sheet} />}
      {tx && <TxSheet t={tx} onClose={() => setTx(null)} Sheet={Sheet} />}
      {sheet === 'settings' && <Sheet title="Settings" onClose={closeSheet}><Settings theme={theme} setTheme={setTheme} /></Sheet>}
    </RowsHost>
  );
}


function Settings({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  const glassOff = new URLSearchParams(location.search).get('glass') === 'off';
  const webgl2 = !!document.createElement('canvas').getContext('webgl2');
  return (
    <div>
      <div className="eyebrow muted" style={{ marginBottom: 8 }}>Appearance</div>
      <GlassSelect label="Theme" value={theme} onChange={setTheme} options={[{ v: 'system', l: 'System' }, { v: 'light', l: 'Light' }, { v: 'dark', l: 'Dark' }]} />
      <div className="eyebrow muted" style={{ margin: '22px 0 6px' }}>Glass</div>
      <p style={{ fontSize: 16, margin: 0 }}>{webgl2 ? 'Liquid Glass is on.' : 'No WebGL2: plain fallback, not the glass.'}</p>
      <a className="btn ghost" style={{ marginTop: 12, textDecoration: 'none' }} href={glassOff ? location.pathname : '?glass=off'}>{glassOff ? 'Turn glass back on' : 'Test the fallback'}</a>
      <p className="muted" style={{ fontSize: 13, marginTop: 18 }}>doit UI preview · sample data for {s.user.name} · today is fixed to 10 Dec 2026</p>
    </div>
  );
}
