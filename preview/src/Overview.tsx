import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@doit/ui/icons';
import { accountIcon } from '@doit/ui/icons';
import { E, s, idr, currentBalance, balanceAccounts, shortDate, recent } from './data';
import { TxRow } from './Home';
import { CategoryRing, FlowChart } from './Charts';
import { CardStack } from './Stack';
import { SwipeRow, useRows } from './Rows';
import { GlassSelect, PeriodPicker, rangeLabel, usePeriod } from './Period';

export type Section = 'balance' | 'flow' | 'accounts' | 'commitments' | 'loans' | 'reimbursements' | 'goals' | 'side' | 'categories';

const month = E.monthKey(s.today);
const lastMonth = E.prevMonth(month);
const sts = E.safeToSpend(s);
const until30 = E.addDays(s.today, 30);
const commit = E.upcomingCommitments(s, until30);
const commitList = [...commit.bills, ...commit.cards, ...commit.inst, ...commit.loans, ...commit.onCard].sort((a, b) => a.date.localeCompare(b.date));
const commitDue = commitList.filter((c) => !commit.onCard.includes(c)).reduce((a, c) => a + c.amount, 0);
const loans = s.loans.map((l) => ({ l, x: E.loanSummary(s, l) }));
const lentOut = loans.filter((v) => v.l.direction === 'lent').reduce((a, v) => a + v.x.outstanding, 0);
const owe = loans.filter((v) => v.l.direction === 'borrowed').reduce((a, v) => a + v.x.outstanding, 0);
const reimb = E.reimbursementTotals(s);
const goalSaved = s.goals.reduce((a, g) => a + g.saved, 0);
const goalTarget = s.goals.reduce((a, g) => a + g.target, 0);
const sideSources = s.incomeSources.filter((x) => x.type !== 'employment');
const biz = [E.prevMonth(month, 3), E.prevMonth(month, 2), lastMonth].map((k) => ({ k, ...E.businessMonth(s, k) }));
// Side income: freelance and consulting received, plus the business's profit (owner withdrawals are not counted again).
const novBySource = E.incomeBySource(s, lastMonth);
const sideNov = sideSources.filter((x) => x.type !== 'small_business').reduce((a, x) => a + (novBySource.get(x.id) ?? 0), 0) + biz[2].profit;

export const SECTIONS: { id: Section; icon: string; title: string; value: () => ReactNode; note: () => string; manage?: boolean }[] = [
  { id: 'flow', icon: 'swap', title: 'Income & expenses', value: () => <span className="neg">−{idr(E.monthSpending(s, month), { compact: true })}</span>, note: () => `Spent in December · received ${idr(E.monthIncome(s, month), { compact: true })}` },
  { id: 'commitments', icon: 'calendar', title: 'Commitments', value: () => <span className="neg">−{idr(commitDue, { compact: true })}</span>, note: () => `${commitList.length} due in the next 30 days` },
  { id: 'loans', icon: 'users', title: 'Loans & lending', value: () => <span className="pos">+{idr(lentOut, { compact: true })}</span>, note: () => `Owed to you · you owe ${idr(owe, { compact: true })}` },
  { id: 'reimbursements', icon: 'briefcase', title: 'Reimbursements', value: () => <span className="pos">+{idr(reimb.receivable, { compact: true })}</span>, note: () => `Still to come back from work` },
  { id: 'goals', icon: 'target', title: 'Savings & goals', value: () => idr(goalSaved, { compact: true }), note: () => `of ${idr(goalTarget, { compact: true })} across ${s.goals.length} goals` },
  { id: 'side', icon: 'store', title: 'Side income', value: () => <span className="pos">+{idr(sideNov, { compact: true })}</span>, note: () => 'November, outside salary' },
  { id: 'accounts', icon: 'bank', title: 'Accounts', value: () => `${s.accounts.filter((a) => a.active).length}`, note: () => '', manage: true },
  { id: 'categories', icon: 'grid', title: 'Categories', value: () => `${s.categories.length}`, note: () => '', manage: true },
];

/** One quiet line per area: bold icon, name, the one number that matters. Details on tap. */
function NavRow({ icon, title, value, onClick }: { icon: string; title: string; value: ReactNode; onClick: () => void }) {
  return (
    <button className="row tx" onClick={onClick}>
      <Icon name={icon} size={22} className="tx-ico" />
      <span className="t" style={{ flex: 1, minWidth: 0 }}>{title}</span>
      {value != null && <span className="num tx-amt">{value}</span>}
      <Icon name="right" size={16} className="muted" />
    </button>
  );
}

/** Full-screen overview that grows out of the balance card's rectangle. */
export function Overview({ from, onClose, onSettings }: { from: DOMRect; onClose: () => void; onSettings: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [section, setSection] = useState<Section | null>(null);
  const [closing, setClosing] = useState(false);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const clipFrom = `inset(${from.top}px ${innerWidth - from.right}px ${innerHeight - from.bottom}px ${from.left}px round 30px)`;
  useLayoutEffect(() => {
    const el = ref.current!;
    if (reduce) return;
    el.animate([{ clipPath: clipFrom, opacity: 0.6 }, { clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(0.2, 0.9, 0.25, 1)' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => {
    if (reduce) return onClose();
    setClosing(true);
    ref.current!.animate([{ clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1 }, { clipPath: clipFrom, opacity: 0.4 }], { duration: 320, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' }).onfinish = onClose;
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && (section ? setSection(null) : close());
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  });
  useEffect(() => { ref.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus(); }, [section]);

  return (
    <div ref={ref} className="layer" role="dialog" aria-modal="true" aria-label="Financial overview" style={closing ? { pointerEvents: 'none' } : undefined}>
      {section ? (
        <Detail id={section} onBack={() => setSection(null)} />
      ) : (
        <>
          <div className="topbar"><div className="col topbar-in">
            <button className="icon-btn" aria-label="Close overview" data-autofocus onClick={close}><Icon name="close" size={22} /></button>
            <h1 className="sr">Overview</h1>
            <div style={{ flex: 1 }} />
            <div style={{ width: 44 }} />
          </div></div>
          <div className="col" style={{ paddingBottom: 48 }}>
            <CardStack />

            <SafeToSpend />

            <div className="week"><FlowChart /></div>

            <nav aria-label="Your money" style={{ marginTop: 10 }}>
              {SECTIONS.filter((x) => !x.manage).map((x) => <NavRow key={x.id} icon={x.icon} title={x.title} value={x.value()} onClick={() => setSection(x.id)} />)}
            </nav>
            <h2 className="eyebrow muted" style={{ margin: '30px 0 0' }}>Manage</h2>
            <nav aria-label="Manage">
              {SECTIONS.filter((x) => x.manage).map((x) => <NavRow key={x.id} icon={x.icon} title={x.title} value={<span className="muted" style={{ fontWeight: 500 }}>{x.value()}</span>} onClick={() => setSection(x.id)} />)}
              <NavRow icon="settings" title="Settings" value={null} onClick={onSettings} />
            </nav>
          </div>
        </>
      )}
    </div>
  );
}

export function SafeToSpend() {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginTop: 10 }}>
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="sts">
        <span className="rp-line" style={{ width: 3, height: 34, flex: 'none' }} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="muted" style={{ display: 'block', fontSize: 13 }}>Safe to spend</span>
          <span className="num" style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>{idr(sts.result)}</span>
          <span className="muted num" style={{ fontSize: 13 }}> · {idr(sts.perDay, { compact: true })}/day</span>
        </span>
        <Icon name="down" size={16} className="muted" style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
      </button>
      {open && (
        <div style={{ fontSize: 16, padding: '4px 0 0 15px' }}>
          <Line k="Spendable cash" v={idr(sts.cash)} />
          {sts.lines.filter((l) => l.total > 0).map((l) => <Line key={l.key} k={`− ${l.label}`} v={idr(-l.total)} />)}
          <Line k="Safe to spend" v={idr(sts.result)} strong />
        </div>
      )}
    </div>
  );
}

const Line = ({ k, v, strong }: { k: string; v: string; strong?: boolean }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderTop: strong ? '1px solid var(--line)' : undefined, fontWeight: strong ? 600 : 400 }}>
    <span className={strong ? '' : 'muted'}>{k}</span><span className="num">{v}</span>
  </div>
);

/* What each screen lets you add. Configuring lives here, behind the card; the + on Home is only for recording. */
const ADDS: Partial<Record<Section, string>> = { accounts: 'account', categories: 'category', commitments: 'bill or subscription', loans: 'loan', reimbursements: 'claim', goals: 'goal', side: 'income source' };

function Detail({ id, onBack }: { id: Section; onBack: () => void }) {
  const [note, setNote] = useState<string | null>(null);
  const title = id === 'balance' ? 'Balance' : SECTIONS.find((x) => x.id === id)!.title;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) ref.current?.animate([{ transform: 'translateX(28px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.2,0.9,0.25,1)' });
    ref.current?.closest('.layer')?.scrollTo(0, 0);
  }, []);
  return (
    <div ref={ref}>
      <div className="topbar"><div className="col topbar-in">
        <button className="icon-btn" aria-label="Back to overview" data-autofocus onClick={onBack}><Icon name="left" size={22} /></button>
        <h1 style={{ flex: 1, margin: 0, textAlign: 'center', fontSize: 16, fontWeight: 700 }}>{title}</h1>
        {ADDS[id] ? <button className="icon-btn" aria-label={`Add ${ADDS[id]}`} title={`Add ${ADDS[id]}`} onClick={() => setNote(`Preview: opens the add form.`)}><Icon name="plus" size={22} className="tx-ico" /></button> : <div style={{ width: 44 }} />}
      </div></div>
      <div className="col" style={{ paddingBottom: 48 }}>
        {note && <p role="status" className="muted" style={{ fontSize: 13, margin: '12px 0 0' }}>{note}</p>}
        {BODY[id]()}
      </div>
    </div>
  );
}

const Big = ({ label, v, note, c }: { label: string; v: string; note?: ReactNode; c?: 'pos' | 'neg' }) => (
  <div style={{ padding: '14px 0 8px' }}>
    <div className="eyebrow muted">{label}</div>
    <div className={`display num ${c ?? ''}`} style={{ fontSize: 40, lineHeight: 1.15, letterSpacing: '-0.02em', marginTop: 2 }}>{v}</div>
    {note && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{note}</div>}
  </div>
);
const H = ({ children }: { children: ReactNode }) => <h3 className="eyebrow muted" style={{ margin: '24px 0 2px' }}>{children}</h3>;
/* Every data row: a SwipeRow whose details and edit open in the shared sheet. */
function Row({ icon, color, t, m, v, vc, fields }: { icon: string; color?: string; t: ReactNode; m?: ReactNode; v: ReactNode; vc?: string; fields?: [string, ReactNode][] }) {
  const [name, setName] = useState<ReactNode>(t);
  const { details } = useRows();
  const title = typeof name === 'string' ? name : String(t);
  const open = (edit = false) => details({ title, icon, amount: v === '' ? undefined : <span className={vc}>{v}</span>, fields: fields ?? (m ? [['Detail', m]] : []), edit, onRename: setName });
  return (
    <SwipeRow label={`${title}${typeof v === 'string' && v ? `, ${v}` : ''}`} onOpen={() => open()} onEdit={() => open(true)}>
      <span data-color={color} style={{ display: 'contents' }}>
        <Icon name={icon} size={22} className="tx-ico" />
        <span style={{ flex: 1, minWidth: 0 }}><span className="t" style={{ display: 'block' }}>{name}</span>{m && <span className="m" style={{ display: 'block' }}>{m}</span>}</span>
        <span className={`num tx-amt ${vc ?? ''}`}>{v}</span>
      </span>
    </SwipeRow>
  );
}
const STATUS: Record<string, string> = {
  to_submit: 'To submit', submitted: 'Submitted', under_review: 'Under review', approved: 'Approved', rejected: 'Rejected',
  partially_reimbursed: 'Partially reimbursed', reimbursed: 'Reimbursed', cancelled: 'Cancelled',
  active: 'Active', partially_repaid: 'Partly repaid', fully_repaid: 'Repaid', overdue: 'Overdue', restructured: 'Restructured', written_off: 'Written off',
};
const accGroups: [string, (t: string) => boolean][] = [['Spendable', (t) => ['bank', 'cash', 'ewallet'].includes(t)], ['Savings', (t) => t === 'savings'], ['Credit cards & PayLater', (t) => t === 'credit_card' || t === 'liability'], ['Investments & assets (estimated)', (t) => t === 'investment' || t === 'asset']];

export const BODY: Record<Section, () => ReactNode> = {
  categories: () => (
    <>
      {(['essential', 'lifestyle', 'financial', 'work', 'business', 'income'] as const).map((g) => {
        const cats = s.categories.filter((c) => c.group === g);
        return cats.length ? (
          <section key={g}>
            <div className="day"><span>{g[0].toUpperCase() + g.slice(1)}</span></div>
            {cats.map((c) => <Row key={c.id} icon={c.icon} t={c.name} v="" fields={[['Group', g[0].toUpperCase() + g.slice(1)]]} />)}
          </section>
        ) : null;
      })}
    </>
  ),
  balance: () => (
    <>
      <Big label="Balance" v={idr(currentBalance)} note="Excludes pending." />
      {balanceAccounts.map((a) => <Row key={a.id} icon={accountIcon[a.type]} color={a.color} t={a.name} m={a.institution + (a.restricted ? ' · locked' : '')} v={idr(E.balance(s, a.id))} />)}
    </>
  ),
  flow: () => (
    <>
      <div style={{ paddingTop: 14 }}><FlowChart height={140} /></div>
      <div style={{ marginTop: 28 }}><CategoryRing /></div>
      <H>Latest</H>
      {recent.slice(0, 8).map((t) => <TxRow key={t.id} t={t} />)}
    </>
  ),
  accounts: () => (
    <>
      <Big label="Net worth" v={idr(E.netWorth(s).net)} note="Owned minus owed." />
      {accGroups.map(([g, f]) => {
        const list = s.accounts.filter((a) => a.active && f(a.type));
        return list.length ? (
          <div key={g}><H>{g}</H>{list.map((a) => { const b = E.balance(s, a.id); return <Row key={a.id} icon={accountIcon[a.type]} color={a.color} t={a.name} m={[a.institution, a.scope === 'business' ? 'business' : '', a.estimated ? 'estimate' : ''].filter(Boolean).join(' · ')} v={idr(b)} vc={b < 0 ? 'neg' : ''} />; })}</div>
        ) : null;
      })}
    </>
  ),
  commitments: () => <Commitments />,
  loans: () => (
    <>
      {(['lent', 'borrowed'] as const).map((d) => (
        <div key={d}>
          <Big label={d === 'lent' ? 'Money I lent' : 'Money I owe'} c={d === 'lent' ? 'pos' : 'neg'} v={`${d === 'lent' ? '+' : '−'}${idr(d === 'lent' ? lentOut : owe)}`} note="" />
          {loans.filter((v) => v.l.direction === d).map(({ l, x }) => (
            <Row key={l.id} icon="users" t={l.party}
              m={<>{STATUS[x.status]} · {x.outstanding ? `due ${shortDate(l.dueDate)}` : `repaid ${idr(x.repaid, { compact: true })}`}<span className="bar" style={{ display: 'block', marginTop: 8 }}><i style={{ width: `${Math.round(x.progress * 100)}%` }} /></span></>}
              v={`${x.outstanding ? (d === 'lent' ? '+' : '−') : ''}${idr(x.outstanding)}`} vc={x.outstanding ? (d === 'lent' ? 'pos' : 'neg') : 'muted'}
              fields={[['Status', STATUS[x.status]], ['Due', shortDate(l.dueDate)], ['Repaid', idr(x.repaid)], ...(x.interest ? [['Interest', idr(x.interest)] as [string, string]] : [])]} />
          ))}
        </div>
      ))}
    </>
  ),
  reimbursements: () => <Claims />,
  goals: () => (
    <>
      <Big label="Saved toward goals" v={idr(goalSaved)} note={`of ${idr(goalTarget)}`} />
      <Goals />
    </>
  ),
  side: () => <SideIncome />,
};

/* Goal icons by kind. */
/* Each goal: an icon and a colour (or a cover image, when the goal has one). All keep white type at 5:1 or better. */
const BOARD: Record<string, { icon: Parameters<typeof Icon>[0]['name']; color: string }> = {
  Emergency: { icon: 'shield', color: '#c8204a' },
  Travel: { icon: 'plane', color: '#1f4e9a' },
  'Down payment': { icon: 'home', color: '#9a4f14' },
  Education: { icon: 'file', color: '#5b3fa0' },
};
const BOARD_DEFAULT = { icon: 'target', color: '#0e6e8c' };

/* Goals mirror the balance card: red, white type. The brighter red rises from the bottom as far as the goal is saved.
   Tap a card: it opens across the row with the details and its actions. */
export function Goals() {
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState('');
  return (
    <div className="boards">
      {s.goals.map((g) => {
        const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
        const on = open === g.id;
        const left = g.monthly - g.contributedThisCycle;
        const look = BOARD[g.kind] ?? BOARD_DEFAULT;
        const img = (g as { image?: string }).image;
        return (
          <div key={g.id} className={`goal ${on ? 'open' : ''}`} style={{ ['--goal' as string]: look.color }}>
            <button type="button" className="goal-face" aria-expanded={on} aria-controls={`goal-${g.id}`}
              aria-label={`${g.name}, ${pct}% saved, by ${shortDate(g.targetDate)}. ${on ? 'Hide' : 'Show'} details`}
              onClick={() => { setOpen(on ? null : g.id); setNote(''); }}
              style={img ? { backgroundImage: `linear-gradient(rgba(0,0,0,.15), rgba(0,0,0,.6)), url(${img})` } : undefined}>
              <span className="goal-head">
                <Icon name={look.icon} size={26} />
                <span className="goal-pie" aria-hidden style={{ background: `conic-gradient(#fff 0 ${pct}%, rgba(255,255,255,.28) 0)` }} />
              </span>
              <span className="goal-text">
                <span className="goal-name">{g.name}</span>
                <span className="goal-pct num">{pct}%</span>
                <span className="goal-by">By {shortDate(g.targetDate)}</span>
              </span>
            </button>
            {on && (
              <div id={`goal-${g.id}`} className="goal-more">
                <dl>
                  <div><dt>Saved</dt><dd className="num">{idr(g.saved)}</dd></div>
                  <div><dt>Target</dt><dd className="num">{idr(g.target)}</dd></div>
                  <div><dt>Each month</dt><dd className="num">{idr(g.monthly)}</dd></div>
                  <div><dt>This month</dt><dd>{left > 0 ? `${idr(left)} still to set aside` : 'Set aside'}</dd></div>
                </dl>
                <div className="goal-acts">
                  {['Add money', 'Edit', 'Pause'].map((l) => <button key={l} type="button" onClick={() => setNote(`Preview: ${l.toLowerCase()} opens here.`)}>{l}</button>)}
                </div>
                {note && <p role="status" style={{ fontSize: 13, margin: '10px 0 0', opacity: .8 }}>{note}</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* Claims, filtered by status from a glass drop-down instead of a row of pills. */
function Claims() {
  const [f, setF] = useState<string>('all');
  const rows = s.claims.map((c) => ({ c, x: E.claimSummary(s, c) }));
  const shown = f === 'all' ? rows : rows.filter((r) => r.x.status === f);
  return (
    <>
      <Big label="Still to come back" c="pos" v={`+${idr(reimb.receivable)}`} note="Not counted until paid." />
      <div style={{ margin: '18px 0 6px' }}>
        <GlassSelect label="Status" value={f} onChange={setF}
          options={[{ v: 'all', l: 'All claims', n: rows.length }, ...Object.keys(STATUS).slice(0, 8).map((k) => ({ v: k, l: STATUS[k], n: reimb.buckets[k]?.count ?? 0 }))]} />
      </div>
      {shown.map(({ c, x }) => <Row key={c.id} icon="briefcase" t={c.purpose} m={`${STATUS[x.status]}${x.status === 'to_submit' ? ` · due ${shortDate(c.deadline)}` : ''}`} v={x.status === 'rejected' || x.status === 'cancelled' ? idr(c.amount) : `+${idr(x.status === 'reimbursed' ? x.paid : x.remaining || c.amount)}`} vc={x.status === 'rejected' || x.status === 'cancelled' ? 'muted' : 'pos'} />)}
    </>
  );
}

/* Commitments: a forward window, chosen from one glass pill. */
export function Commitments() {
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const c = E.upcomingCommitments(s, E.addDays(s.today, +days));
  const list = [...c.bills, ...c.cards, ...c.inst, ...c.loans, ...c.onCard].sort((a, b) => a.date.localeCompare(b.date));
  const due = list.filter((x) => !c.onCard.includes(x)).reduce((a, x) => a + x.amount, 0);
  return (
    <>
      <div style={{ paddingTop: 14 }}><GlassSelect label="Window" value={days} onChange={setDays} options={[{ v: '7', l: 'Next 7 days' }, { v: '30', l: 'Next 30 days' }, { v: '90', l: 'Next 90 days' }]} /></div>
      <Big label="Due" c="neg" v={`−${idr(due)}`} note="Card charges excluded." />
      {list.map((x) => <Row key={x.id} icon={x.kind === 'subscription' ? 'repeat' : x.kind === 'card' ? 'card' : x.kind === 'installment' ? 'layers' : x.kind === 'loan' ? 'users' : 'receipt'} t={x.label} m={`${shortDate(x.date)}${c.onCard.includes(x) ? ' · on credit card' : ''}`} v={`−${idr(x.amount)}`} vc={c.onCard.includes(x) ? 'muted' : 'neg'} />)}
    </>
  );
}

/* Side income: business profit by month and freelance by source, for the chosen period. */
function SideIncome() {
  const [r, setR] = usePeriod('half');
  const months: string[] = [];
  for (let m = r.from.slice(0, 7); m <= r.to.slice(0, 7); m = E.prevMonth(m, -1)) months.push(m);
  const biz = months.map((k) => ({ k, ...E.businessMonth(s, k) }));
  const free = sideSources.filter((x) => x.type !== 'small_business').map((x) => ({ x, v: months.reduce((a, m) => a + (E.incomeBySource(s, m).get(x.id) ?? 0), 0) }));
  const total = biz.reduce((a, b) => a + b.profit, 0) + free.reduce((a, f) => a + f.v, 0);
  return (
    <>
      <div style={{ paddingTop: 14 }}><PeriodPicker value={r} onChange={setR} /></div>
      <Big label="Side income" c="pos" v={`+${idr(total)}`} note="Business profit is estimated, before tax." />
      <H>Rumah Sangrai profit</H>
      {biz.map((b) => <Row key={b.k} icon="store" t={new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(`${b.k}-15`))} m={`Owner withdrawals ${idr(b.withdrawals, { compact: true })}`} v={`${b.profit < 0 ? '−' : '+'}${idr(Math.abs(b.profit))}`} vc={b.profit < 0 ? 'neg' : 'pos'} />)}
      <H>Freelance & consulting</H>
      {free.map(({ x, v }) => <Row key={x.id} icon="wallet" t={x.name} m={x.payer} v={`+${idr(v)}`} vc="pos" />)}
      <p className="muted" style={{ fontSize: 13 }}>{rangeLabel(r)} · counted by whole month.</p>
    </>
  );
}
