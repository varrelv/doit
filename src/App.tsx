import { useEffect, useRef, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Provider, useApp } from './state/store';
import { Icon, Logo } from './ui/icons';
import { CaptureSheet } from './screens/Capture';
import Home from './screens/Home';
import { Activity, TxDetail } from './screens/Activity';
import Wishlist from './screens/Wishlist';
import { Insights, NetWorth } from './screens/Insights';
import { Profile, Settings, Devices, More } from './screens/Profile';
import { Accounts, AccountDetail } from './screens/Accounts';
import { Plans, PlanDetail, Goals } from './screens/Plans';
import { Income, Business } from './screens/Income';
import { Cards, Subscriptions } from './screens/Commitments';
import { Loans, LoanDetail } from './screens/Loans';
import { Reimbursements, ClaimDetail } from './screens/Reimbursements';
import { CaptureHub, Inbox, Import, Reconcile } from './screens/Evidence';
import { Calendar, Travel } from './screens/Calendar';
import { reimbursementTotals } from './domain/engine';
import { NAV } from './nav';



function Sidebar() {
  const { s, openCapture } = useApp();
  const counts: Record<string, number> = {
    '/inbox': s.inbox.filter((i) => i.state === 'new').length,
    '/reimbursements': reimbursementTotals(s).buckets.to_submit?.count ?? 0,
    '/reconcile': s.statement.state === 'parsed' ? 1 : 0,
  };
  return (
    <nav className="sidebar" aria-label="All sections">
      <div style={{ padding: '0 8px 8px' }}><Logo /></div>
      <button className="btn primary side-add" onClick={() => openCapture()}><Icon name="plus" size={18} /> Capture</button>
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="side-group">{g.group}</div>
          {g.items.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'} className={({ isActive }) => `side-link ${isActive ? 'active' : ''}`}>
              <Icon name={i.icon} size={18} /> {i.label}{counts[i.to] ? <span className="badge warn">{counts[i.to]}</span> : null}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}

const TABS = [
  { to: '/', label: 'Home', icon: 'home' }, { to: '/activity', label: 'Activity', icon: 'activity' }, { to: '/wishlist', label: 'Wishlist', icon: 'wish' },
  { to: '/insights', label: 'Insights', icon: 'insights' }, { to: '/profile', label: 'Profile', icon: 'user' },
];

/** Floating + gets out of the way while reading down a list and comes back on any scroll up. */
function useHideOnScrollDown(resetKey: string) {
  const [hidden, setHidden] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    setHidden(false); last.current = 0;
    const on = () => {
      const y = window.scrollY, dy = y - last.current;
      if (Math.abs(dy) < 6) return;
      setHidden(dy > 0 && y > 80);
      last.current = y;
    };
    addEventListener('scroll', on, { passive: true });
    return () => removeEventListener('scroll', on);
  }, [resetKey]);
  return hidden;
}

function Shell() {
  const { prefs, openCapture, toasts, dismissToast, capture } = useApp();
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  const fabHidden = useHideOnScrollDown(loc.pathname);
  // Deep links for Apple Shortcuts: /?capture=text&q=makan%2075rb
  useEffect(() => {
    const p = new URLSearchParams(loc.search);
    if (p.get('capture')) openCapture(p.get('capture') ?? undefined, p.get('q') ? { text: p.get('q')! } : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className={`app ${prefs.hideAmounts ? 'hide-amounts' : ''}`}>
      <Sidebar />
      <main className="main" id="main">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/activity/:id" element={<TxDetail />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/networth" element={<NetWorth />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/more" element={<More />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/devices" element={<Devices />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/accounts/:id" element={<AccountDetail />} />
          <Route path="/plans" element={<Plans />} />
          <Route path="/plans/:id" element={<PlanDetail />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/income" element={<Income />} />
          <Route path="/business" element={<Business />} />
          <Route path="/cards" element={<Cards />} />
          <Route path="/subscriptions" element={<Subscriptions />} />
          <Route path="/loans" element={<Loans />} />
          <Route path="/loans/:id" element={<LoanDetail />} />
          <Route path="/reimbursements" element={<Reimbursements />} />
          <Route path="/reimbursements/:id" element={<ClaimDetail />} />
          <Route path="/capture" element={<CaptureHub />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/import" element={<Import />} />
          <Route path="/reconcile" element={<Reconcile />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/travel" element={<Travel />} />
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => `tab ${isActive ? 'active' : ''}`}>
            <Icon name={t.icon} size={21} />{t.label}
          </NavLink>
        ))}
      </nav>
      {!capture.open && <button className={`fab ${fabHidden ? 'away' : ''}`} tabIndex={fabHidden ? -1 : 0} aria-hidden={fabHidden || undefined} aria-label="Capture a transaction" onClick={() => openCapture()}><Icon name="plus" size={26} /></button>}
      <CaptureSheet />
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div className="toast" key={t.id}>
            {t.text}
            {t.undo && <button onClick={() => { t.undo!(); dismissToast(t.id); }}>Undo</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  return <Provider><BrowserRouter><Shell /></BrowserRouter></Provider>;
}
