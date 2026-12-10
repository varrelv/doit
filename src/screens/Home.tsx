import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import * as E from '../domain/engine';
import { Icon, Logo } from '../ui/icons';
import { Money, Section, Sheet, Bar, fmtDay, fmtDate, relDays, Empty, Skeleton, SyncPill, OfflineBanner, Stat } from '../ui/kit';
import { TxRow } from './Activity';

export function SafeToSpendSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { s } = useApp();
  const x = E.safeToSpend(s);
  const [openLine, setOpenLine] = useState<string | null>(null);
  return (
    <Sheet open={open} onClose={onClose} title="How Safe-to-Spend works">
      <p className="muted small" style={{ marginTop: -6 }}>Money you can spend freely until payday ({fmtDay(s.payday)}), after everything you've already promised.</p>
      <div className="card flat">
        <div className="kv"><span className="k">Available cash <span className="xs faint">(personal bank, cash, e-wallet)</span></span><span className="v"><Money v={x.cash} /></span></div>
        {x.lines.map((l) => (
          <div key={l.key}>
            <button className="kv" style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px dashed var(--line)', textAlign: 'left', padding: '8px 0' }} onClick={() => setOpenLine(openLine === l.key ? null : l.key)} aria-expanded={openLine === l.key}>
              <span className="k">− {l.label} <span className="xs faint">({l.items.length})</span></span>
              <span className="v"><Money v={-l.total} /></span>
            </button>
            {openLine === l.key && (
              <div style={{ padding: '4px 0 8px 14px' }}>
                {l.items.length === 0 && <div className="xs faint">Nothing due before payday.</div>}
                {l.items.map((i) => <div className="kv xs" key={i.id}><Link className="k" to={i.to ?? '#'} onClick={onClose}>{i.label} · {fmtDate(i.date)}</Link><span className="v"><Money v={i.amount} /></span></div>)}
              </div>
            )}
          </div>
        ))}
        <div className="kv total"><span>Safe to spend</span><span className="v"><Money v={x.result} /></span></div>
        <div className="kv xs"><span className="k">÷ {x.daysLeft} days until payday</span><span className="v"><Money v={x.perDay} /> / day</span></div>
      </div>

      <div className="section" style={{ marginTop: 18 }}><h2 style={{ fontSize: 17 }}>Deliberately not counted</h2></div>
      <div className="card flat list">
        {x.excluded.filter((e) => e.amount > 0).map((e) => (
          <div className="row" key={e.label} style={{ minHeight: 44 }}>
            <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{e.label}</div><div className="meta">{e.why}</div></div>
            <div className="amt muted"><Money v={e.amount} /></div>
          </div>
        ))}
      </div>
      {x.onCard.length > 0 && (
        <div className="note" style={{ marginTop: 12 }}><Icon name="info" size={16} />
          <span>{x.onCard.length} subscriptions and bills charged to credit cards ({x.onCard.map((c) => c.label).join(', ')}) aren't subtracted again: they'll be in your next card statement, which is counted when it's due.</span>
        </div>
      )}
    </Sheet>
  );
}

export default function Home() {
  const { s, prefs } = useApp();
  const [sts, setSts] = useState(false);
  if (prefs.loading) return <><div className="topbar"><Logo /><div className="spacer" /><SyncPill /></div><Skeleton rows={5} /></>;
  if (s.accounts.length === 0) return <HomeEmpty />;

  const x = E.safeToSpend(s);
  const month = E.monthKey(s.today);
  const spend = E.monthSpending(s, month);
  const lastSpend = E.monthSpending(s, E.prevMonth(month));
  const income = E.monthIncome(s, month);
  const expected = s.incomeRecords.filter((r) => r.dueDate.startsWith(month) && r.status !== 'received').reduce((a, r) => a + r.expected - r.received, 0);
  const savedThisCycle = s.goals.reduce((a, g) => a + g.contributedThisCycle, 0);
  const upcoming = E.calendarEvents(s).filter((e) => !e.actual && e.date >= s.today && E.daysBetween(s.today, e.date) <= 14 && e.type !== 'goal' && e.type !== 'wish' && e.type !== 'travel').slice(0, 6);
  const activePlans = s.plans.filter((p) => E.planActive(s, p) && !p.essential).slice(0, 3);
  const recent = s.transactions.filter((t) => !t.deletedAt).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const insights = E.insights(s);
  const hour = new Date().getHours();
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 18 ? 'Selamat sore' : 'Selamat malam';
  const weekendPlan = s.plans.find((p) => p.id === 'plan-weekend');
  const reminders = buildReminders();

  function buildReminders() {
    const r: { icon: string; text: string; to: string; tone: string }[] = [];
    for (const c of s.claims) {
      const cs = E.claimSummary(s, c);
      if (cs.status === 'to_submit') r.push({ icon: 'briefcase', text: `Submit "${c.purpose}" claim — due ${relDays(cs.deadlineIn)}`, to: `/reimbursements/${c.id}`, tone: cs.deadlineIn <= 5 ? 'warn' : '' });
    }
    for (const l of s.loans) { const ls = E.loanSummary(s, l); if (ls.status === 'overdue' && l.direction === 'lent') r.push({ icon: 'users', text: `${l.party} is ${-ls.dueIn} days late on Rp ${new Intl.NumberFormat('id-ID').format(ls.outstanding)}`, to: `/loans/${l.id}`, tone: 'warn' }); }
    const inbox = s.inbox.filter((i) => i.state === 'new').length;
    if (inbox && s.gmailConnected) r.push({ icon: 'inbox', text: `${inbox} receipts waiting for review`, to: '/inbox', tone: '' });
    if (s.statement.state !== 'reconciled') r.push({ icon: 'file', text: 'November BCA statement is ready to reconcile', to: '/import', tone: '' });
    r.push({ icon: 'shield', text: 'Last backup 12 days ago. iOS can clear web-app storage — back up now', to: '/devices', tone: '' });
    return r;
  }

  return (
    <div>
      <div className="topbar">
        <span className="mobile-only"><Logo size={30} /></span>
        <div className="spacer" />
        <SyncPill />
        <Link to="/calendar" className="icon-btn" aria-label="Calendar"><Icon name="calendar" size={19} /></Link>
      </div>
      <OfflineBanner />
      <p className="muted small mobile-only" style={{ margin: '4px 2px 10px' }}>{greet}, {s.user.name.split(' ')[0]} · {fmtDay(s.today)}</p>
      <div className="desk-only">
        <h1 className="page-title">{greet}, {s.user.name.split(' ')[0]}</h1>
        <p className="page-sub">{fmtDay(s.today)} · {x.daysLeft} days until payday</p>
      </div>

      <div className="cols">
        <div>
          <section className="hero" aria-label="Safe to spend">
            <div className="hero-ring" /><div className="hero-ring r2" />
            <div className="label">Safe to spend until payday</div>
            <div className="big"><Money v={x.result} /></div>
            <div className="sub">≈ <Money v={x.perDay} /> a day for {x.daysLeft} days · payday {fmtDate(s.payday, { weekday: 'short', day: 'numeric', month: 'short' })}</div>
            <div className="chips">
              <button className="chip" onClick={() => setSts(true)}><Icon name="info" size={14} /> See the math</button>
              <span className="chip"><Icon name="wallet" size={14} /> Cash <Money v={x.cash} compact /></span>
              <span className="chip"><Icon name="clock" size={14} /> Committed <Money v={x.committed} compact /></span>
            </div>
          </section>

          {prefs.weekendMode && weekendPlan && (() => {
            const w = E.planSpent(s, weekendPlan);
            const wkCommit = E.calendarEvents(s).filter((e) => !e.actual && e.date >= '2026-12-11' && e.date <= '2026-12-13');
            return (
              <Link to={`/plans/${weekendPlan.id}`} className="card link" style={{ marginTop: 12, display: 'flex', gap: 14, alignItems: 'center' }}>
                <div className="ico tint" style={{ ['--c' as string]: '#b07a4f' }}><Icon name="sun" /></div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 500 }}>Weekend Mode · starts tomorrow</div>
                  <div className="small muted"><Money v={w.remaining} compact /> of <Money v={w.allocated} compact /> left · {wkCommit.length ? `${wkCommit.length} payment${wkCommit.length > 1 ? 's' : ''} due` : 'nothing due'}</div>
                  <div style={{ marginTop: 8 }}><Bar value={w.spent} max={w.allocated} thin /></div>
                </div>
                <Icon name="right" className="faint" />
              </Link>
            );
          })()}

          <div className="grid-2" style={{ marginTop: 12 }}>
            <Link to="/accounts"><Stat icon="bank" k="Total balances" v={<Money v={E.personalBalances(s)} compact />} d="Bank, cash, e-wallet, savings" /></Link>
            <Link to="/accounts"><Stat icon="wallet" k="Available cash" v={<Money v={x.cash} compact />} d="Excludes savings & business" /></Link>
            <Link to="/income">{income === 0 && expected
              ? <Stat icon="dn" k="Income · Dec" v={<><Money v={expected} compact /> <span className="small muted" style={{ fontWeight: 400 }}>expected</span></>} d="Nothing received yet · not counted until it arrives" />
              : <Stat icon="dn" k="Income · Dec" v={<Money v={income} compact />} d={expected ? <>+ <Money v={expected} compact /> expected, not counted</> : 'This month'} />}</Link>
            <Link to="/insights"><Stat icon="up" k="Spending · Dec" v={<Money v={spend} compact />} d={<>Nov total <Money v={lastSpend} compact /></>} /></Link>
          </div>
          <Link to="/goals" className="card tight link" style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="ico tint" style={{ ['--c' as string]: '#3f6f5a' }}><Icon name="piggy" /></div>
            <div style={{ flex: 1 }}><div className="small muted">Saved this pay cycle</div><div style={{ fontWeight: 600 }}><Money v={savedThisCycle} /> <span className="small muted" style={{ fontWeight: 400 }}>· <Money v={x.lines.find((l) => l.key === 'savings')!.total} compact /> still planned</span></div></div>
            <Icon name="right" className="faint" />
          </Link>

          <Section title="Coming up" to="/calendar" more="Calendar">
            <div className="card list">
              {upcoming.length === 0 && <div className="empty small">Nothing due in the next two weeks.</div>}
              {upcoming.map((e, i) => (
                <Link to={e.to} className="row clickable" key={i}>
                  <div className="ico sm" style={{ color: e.type === 'loan_in' || e.type === 'expected' ? 'var(--good)' : undefined }}><Icon name={evIcon(e.type)} size={16} /></div>
                  <div className="grow"><div className="title">{e.label}</div><div className="meta">{fmtDay(e.date)} · {relDays(E.daysBetween(s.today, e.date))}{e.type === 'loan_in' || e.type === 'expected' ? ' · expected, not counted' : ''}</div></div>
                  {e.amount !== undefined && <div className={`amt ${e.type === 'loan_in' || e.type === 'expected' ? 'good' : ''}`}><Money v={e.amount} /></div>}
                </Link>
              ))}
            </div>
          </Section>

          <Section title="Recent" to="/activity">
            <div className="card list">{recent.map((t) => <TxRow key={t.id} t={t} />)}</div>
          </Section>
        </div>

        <div>
          <Section title="Reminders">
            <div className="card list">
              {reminders.map((r, i) => (
                <Link to={r.to} className="row clickable" key={i}>
                  <div className={`ico sm ${r.tone}`} style={r.tone === 'warn' ? { background: 'var(--warn-soft)', color: 'var(--warn)' } : undefined}><Icon name={r.icon} size={16} /></div>
                  <div className="grow"><div className="title" style={{ whiteSpace: 'normal', fontWeight: 400 }}>{r.text}</div></div>
                  <Icon name="right" size={16} className="faint" />
                </Link>
              ))}
            </div>
          </Section>

          <Section title="Pocket Plans" to="/plans">
            <div className="grid">
              {activePlans.map((p) => {
                const v = E.planSpent(s, p);
                return (
                  <Link to={`/plans/${p.id}`} className="card tight link" key={p.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                      <span style={{ fontWeight: 500 }}>{p.name}</span>
                      <span className="small"><Money v={v.remaining} /> <span className="muted">left</span></span>
                    </div>
                    <Bar value={v.spent} max={v.allocated} />
                    <div className="xs faint" style={{ marginTop: 6 }}>{p.period} · <Money v={v.spent} /> of <Money v={v.allocated} /></div>
                  </Link>
                );
              })}
            </div>
          </Section>

          <IncomeOverview />

          {insights[0] && (
            <Section title="Worth knowing" to="/insights" more="Insights">
              <div className="card">
                <div style={{ display: 'flex', gap: 10 }}><Icon name="sparkle" className={insights[0].tone === 'watch' ? 'warn' : 'good'} />
                  <div><div style={{ fontWeight: 500 }}>{insights[0].title}</div><div className="small muted">{insights[0].body}</div></div></div>
              </div>
            </Section>
          )}

          <div className="mobile-only">
            <Section title="Pockets" to="/more" more="Everything">
              <div className="grid-3">
                {[['Accounts', 'bank', '/accounts'], ['Plans', 'layers', '/plans'], ['Goals', 'target', '/goals'], ['Loans', 'users', '/loans'], ['Reimburse', 'briefcase', '/reimbursements'], ['Income', 'wallet', '/income'], ['Cards', 'card', '/cards'], ['Business', 'store', '/business'], ['Calendar', 'calendar', '/calendar']].map(([l, i, to]) => (
                  <Link key={to} to={to} className="tile" style={{ minHeight: 78, alignItems: 'flex-start' }}><Icon name={i} size={20} className="muted" /><span className="t">{l}</span></Link>
                ))}
              </div>
            </Section>
          </div>
        </div>
      </div>
      <SafeToSpendSheet open={sts} onClose={() => setSts(false)} />
    </div>
  );
}

function IncomeOverview() {
  const { s } = useApp();
  const months = [E.prevMonth(E.monthKey(s.today), 3), E.prevMonth(E.monthKey(s.today), 2), E.prevMonth(E.monthKey(s.today), 1)];
  const totals = new Map<string, number>();
  for (const m of months) for (const [k, v] of E.incomeBySource(s, m)) totals.set(k, (totals.get(k) ?? 0) + v);
  const withdrawals = months.reduce((a, m) => a + E.businessMonth(s, m).withdrawals, 0);
  const parts = [...totals.entries()].map(([k, v]) => ({ name: s.incomeSources.find((x) => x.id === k)?.name ?? 'Other', v }));
  const all = parts.reduce((a, p) => a + p.v, 0);
  const colors = ['var(--accent)', '#b0925a', '#6b7f99', '#8c6b8f'];
  return (
    <Section title="Income sources" to="/income">
      <div className="card">
        <div className="small muted" style={{ marginBottom: 10 }}>Received Sep–Nov · <Money v={all} compact /></div>
        <div className="stack-bar">{parts.map((p, i) => <i key={p.name} style={{ width: `${(p.v / all) * 100}%`, background: colors[i % 4] }} />)}</div>
        <div style={{ marginTop: 10 }}>
          {parts.map((p, i) => <div className="kv small" key={p.name}><span className="k"><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 3, background: colors[i % 4], marginRight: 8 }} />{p.name}</span><span className="v"><Money v={p.v} compact /> · {Math.round((p.v / all) * 100)}%</span></div>)}
        </div>
        <div className="xs faint" style={{ marginTop: 8 }}>Owner withdrawals from Rumah Sangrai (<Money v={withdrawals} compact />) are transfers from your own business, so they aren't counted again as income.</div>
      </div>
    </Section>
  );
}

export function evIcon(t: string) {
  return ({ income: 'dn', expected: 'clock', bill: 'receipt', card: 'card', subscription: 'repeat', installment: 'layers', loan_out: 'users', loan_in: 'users', reimb: 'briefcase', invoice: 'file', goal: 'target', wish: 'wish', travel: 'plane' } as Record<string, string>)[t] ?? 'dots';
}

function HomeEmpty() {
  const { openCapture } = useApp();
  return (
    <div>
      <div className="topbar"><Logo size={30} /><div className="spacer" /><SyncPill /></div>
      <h1 className="page-title" style={{ marginTop: 24 }}>Enjoy your money.<br />Understand it. Plan what's next.</h1>
      <p className="page-sub">doit works on this device first. Nothing is connected until you choose to connect it.</p>
      <div className="grid">
        {[['bank', 'Add your accounts', 'BCA, Jago, GoPay, cash — just a name and a balance. No bank login.', '/accounts'],
          ['wallet', 'Tell doit when you get paid', 'Your payday sets the Safe-to-Spend window.', '/income'],
          ['file', 'Or import a BCA statement', 'PDF stays on your device; we read it locally.', '/import']].map(([i, t, b, to]) => (
          <Link to={to} className="card link" key={t} style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div className="ico tint" style={{ ['--c' as string]: '#2e6a4f' }}><Icon name={i} /></div>
            <div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>{t}</div><div className="small muted">{b}</div></div><Icon name="right" className="faint" />
          </Link>
        ))}
      </div>
      <Empty icon="plus" title="Your first transaction" body="Log a coffee or a lunch to see how capture feels." action={<button className="btn primary" onClick={() => openCapture()}>Capture something</button>} />
    </div>
  );
}
