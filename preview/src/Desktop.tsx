import { useEffect, useState } from 'react';
import { Icon } from '@doit/ui/icons';
import type { Transaction } from '@doit/domain/types';
import { recent, dayLabel } from './data';
import { Logo } from './Logo';
import { AddCard, TxRow, type AddKind } from './Home';
import { BODY, Commitments, Goals, SafeToSpend, SECTIONS, type Section } from './Overview';
import { CategoryRing, FlowChart } from './Charts';
import { CardStack } from './Stack';

/* Desktop is the phone app opened out, not a new app: the same parts, laid side by side.
   The sidebar replaces tapping through the overview; nothing here exists only on desktop. */

const WIDE = '(min-width: 1024px)';
export function useWide() {
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const mq = matchMedia(WIDE); const f = () => setWide(mq.matches); mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, []);
  return wide;
}

export function Desktop({ onAdd, onSettings }: { onAdd: (k: AddKind, amount?: number, income?: boolean, cat?: string) => void; onSettings: () => void }) {
  const [section, setSection] = useState<Section | null>(null);
  const title = section ? SECTIONS.find((x) => x.id === section)!.title : 'Overview';
  useEffect(() => { document.title = `${title} — doit`; window.scrollTo(0, 0); }, [title]);

  const groups: { day: string; items: Transaction[] }[] = [];
  for (const t of recent) {
    const d = dayLabel(t.date);
    if (groups.at(-1)?.day !== d) groups.push({ day: d, items: [] });
    groups.at(-1)!.items.push(t);
  }
  const link = (id: Section | null, icon: string, name: string) => (
    <button key={name} type="button" className="side-link" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}>
      <Icon name={icon} size={20} />{name}
    </button>
  );

  return (
    <div className="dash">
      <aside className="dash-side">
        <div className="dash-logo"><Logo size={30} /></div>
        <nav aria-label="Your money">
          {link(null, 'grid', 'Overview')}
          {SECTIONS.filter((x) => !x.manage).map((x) => link(x.id, x.icon, x.title))}
        </nav>
        <nav aria-label="Manage" className="dash-manage">
          <h2 className="eyebrow muted">Manage</h2>
          {SECTIONS.filter((x) => x.manage).map((x) => link(x.id, x.icon, x.title))}
          <button type="button" className="side-link" onClick={onSettings}><Icon name="settings" size={20} />Settings</button>
        </nav>
      </aside>

      <main className="dash-main">
        <h1 className="dash-title">{title}</h1>
        {section ? (
          <div className="dash-detail">{BODY[section]()}</div>
        ) : (
          <div className="dash-grid">
            <div className="dash-col">
              <CardStack />
              <SafeToSpend />
              <section className="panel" aria-label="Recent transactions">
                <h2 className="panel-h">Recent transactions</h2>
                <div className="panel-body" tabIndex={0} aria-label="Recent transactions, scrollable">
                {groups.map((g) => (
                  <section key={g.day}>
                    <div className="day"><span>{g.day}</span></div>
                    {g.items.map((t) => <TxRow key={t.id} t={t} />)}
                  </section>
                ))}
                </div>
                <button type="button" className="link-btn" onClick={() => setSection('flow')}>All income & expenses</button>
              </section>
            </div>
            <div className="dash-col">
              <section className="panel"><FlowChart height={160} /></section>
              <section className="panel"><CategoryRing /></section>
            </div>
            <div className="dash-col">
              <section className="panel" aria-label="Commitments"><h2 className="panel-h">Commitments</h2><div className="panel-body" tabIndex={0} aria-label="Commitments, scrollable"><Commitments /></div></section>
              <section className="panel" aria-label="Savings & goals"><h2 className="panel-h">Savings & goals</h2><div className="panel-body" tabIndex={0} aria-label="Savings & goals, scrollable"><Goals /></div></section>
            </div>
          </div>
        )}
      </main>

      <div className="add-dock dash-add"><AddCard onAdd={onAdd} /></div>
    </div>
  );
}
