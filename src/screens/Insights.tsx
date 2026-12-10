import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import * as E from '../domain/engine';
import { Icon } from '../ui/icons';
import { Page, Money, Seg, Section, Stat, Explain, Skeleton, fmtDate, accName } from '../ui/kit';

const mLabel = (k: string) => fmtDate(`${k}-01`, { month: 'short' });

export function Bars({ data, keys, colors, height = 150 }: { data: { key: string; [k: string]: number | string }[]; keys: string[]; colors: string[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => keys.map((k) => Math.abs(Number(d[k])))));
  return (
    <div className="bars" style={{ height }} role="img" aria-label={`Bar chart of ${keys.join(' and ')} by month`}>
      {data.map((d) => (
        <div className="col" key={d.key}>
          <div className="pair">{keys.map((k, i) => <div key={k} className="b" title={`${k}: Rp ${new Intl.NumberFormat('id-ID').format(Number(d[k]))}`} style={{ height: `${(Math.max(0, Number(d[k])) / max) * 100}%`, background: colors[i] }} />)}</div>
          <div className="lbl">{mLabel(d.key)}</div>
        </div>
      ))}
    </div>
  );
}

export function Insights() {
  const { s, prefs } = useApp();
  const [tab, setTab] = useState<'overview' | 'spending' | 'income' | 'business'>('overview');
  const months = E.monthlySeries(s, 6).map((m) => m.key);
  const [month, setMonth] = useState(E.prevMonth(E.monthKey(s.today)));
  if (prefs.loading) return <Page title="Insights"><Skeleton /></Page>;
  return (
    <Page title="Insights" sub="Every number links back to the transactions behind it. No guesses, no AI." actions={<Link to="/networth" className="btn sm"><Icon name="coins" size={15} /> Net worth</Link>}>
      <Seg label="Insight type" value={tab} onChange={setTab} options={[{ value: 'overview', label: 'Overview' }, { value: 'spending', label: 'Spending' }, { value: 'income', label: 'Income' }, { value: 'business', label: 'Business' }]} />
      <div className="chips scroll" style={{ margin: '12px 0' }}>
        {[...months].reverse().map((m) => <button key={m} aria-pressed={month === m} className={`chip ${month === m ? 'on' : ''}`} onClick={() => setMonth(m)}>{fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })}{m === E.monthKey(s.today) ? ' (so far)' : ''}</button>)}
      </div>
      {tab === 'overview' && <Overview month={month} />}
      {tab === 'spending' && <Spending month={month} />}
      {tab === 'income' && <IncomeTab month={month} />}
      {tab === 'business' && <BusinessTab />}
    </Page>
  );
}

function Overview({ month }: { month: string }) {
  const { s } = useApp();
  const inc = E.monthIncome(s, month), sp = E.monthSpending(s, month);
  const series = E.monthlySeries(s, 6);
  const fc = E.forecastToPayday(s);
  const ins = E.insights(s);
  const owed = s.loans.filter((l) => l.direction === 'borrowed').reduce((a, l) => a + E.loanSummary(s, l).outstanding, 0);
  const lent = s.loans.filter((l) => l.direction === 'lent').reduce((a, l) => a + E.loanSummary(s, l).outstanding, 0);
  const reimb = E.reimbursementTotals(s);
  const prevSp = E.monthSpending(s, E.prevMonth(month));
  return (
    <div className="cols">
      <div>
        <div className="grid-2">
          <Stat k="Income" v={<Money v={inc} compact />} d="Salary, freelance, interest" />
          <Stat k="Personal spending" v={<Money v={sp} compact />} d={<>{prevSp ? `${sp > prevSp ? '+' : ''}${Math.round(((sp - prevSp) / prevSp) * 100)}% vs ${mLabel(E.prevMonth(month))}` : ''}</>} />
          <Stat k="Kept" v={<Money v={inc - sp} compact />} d={inc ? `${Math.round(((inc - sp) / inc) * 100)}% savings rate` : '—'} />
          <Stat k="Side-business profit" v={<Money v={E.businessMonth(s, month).profit} compact />} d="Estimated, before tax" />
        </div>
        <Section title="Six months">
          <div className="card">
            <Bars data={series} keys={['income', 'spending']} colors={['var(--accent)', '#c7a46a']} />
            <div className="legend" style={{ marginTop: 10 }}><span><i style={{ background: 'var(--accent)' }} />Income</span><span><i style={{ background: '#c7a46a' }} />Personal spending</span></div>
            <div className="xs faint" style={{ marginTop: 8 }}>August includes the iPhone (one purchase on a 12-month 0% plan; monthly card bills aren't counted again). December is month-to-date.</div>
          </div>
        </Section>
        <Section title="Cash-flow forecast">
          <div className="card">
            <div className="kv"><span className="k">Average daily spending (last 3 months)</span><span className="v"><Money v={fc.avgDaily} /></span></div>
            <div className="kv"><span className="k">Projected until payday</span><span className="v"><Money v={fc.projectedSpend} /></span></div>
            <div className="kv total"><span>Cash left the day before payday</span><span className={`v ${fc.endCash < 0 ? 'danger' : ''}`}><Money v={fc.endCash} /></span></div>
            <Explain>{fc.basis}</Explain>
          </div>
        </Section>
      </div>
      <div>
        <Section title="Worth knowing">
          <div className="grid">
            {ins.map((i) => (
              <div className="card" key={i.id}>
                <div style={{ display: 'flex', gap: 10 }}>
                  <Icon name={i.tone === 'watch' ? 'alert' : i.tone === 'good' ? 'check' : 'info'} className={i.tone === 'watch' ? 'warn' : i.tone === 'good' ? 'good' : 'muted'} />
                  <div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>{i.title}</div><div className="small muted">{i.body}</div><Explain>{i.basis}</Explain></div>
                </div>
              </div>
            ))}
          </div>
        </Section>
        <Section title="Obligations & receivables">
          <div className="card">
            <Link to="/loans" className="kv"><span className="k">Loans you owe</span><span className="v"><Money v={owed} /></span></Link>
            <Link to="/loans" className="kv"><span className="k">Money lent to others</span><span className="v good"><Money v={lent} /></span></Link>
            <Link to="/reimbursements" className="kv"><span className="k">Reimbursements outstanding</span><span className="v good"><Money v={reimb.receivable} /></span></Link>
            <Link to="/business" className="kv"><span className="k">Unpaid invoices (business)</span><span className="v good"><Money v={E.receivablesInvoices(s)} /></span></Link>
            <div className="xs faint" style={{ marginTop: 6 }}>Receivables are money owed to you. None of it counts as cash until it arrives.</div>
          </div>
        </Section>
      </div>
    </div>
  );
}

function Spending({ month }: { month: string }) {
  const { s } = useApp();
  const cats = E.categoryBreakdown(s, month);
  const prev = new Map(E.categoryBreakdown(s, E.prevMonth(month)).map((c) => [c.category.id, c.amount]));
  const total = cats.reduce((a, c) => a + c.amount, 0);
  const merch = E.merchantBreakdown(s, month).slice(0, 8);
  const subs = s.subscriptions.map((x) => ({ ...x, idr: x.currency === 'IDR' ? x.amount : E.idrFromRate(s, x.amount, x.currency) }));
  const annual = subs.reduce((a, x) => a + (x.frequency === 'monthly' ? x.idr * 12 : x.idr), 0);
  return (
    <div className="cols">
      <div>
        <Section title="By category">
          <div className="card">
            <div className="stack-bar" style={{ marginBottom: 12 }}>{cats.map((c) => <i key={c.category.id} style={{ width: `${(c.amount / total) * 100}%`, background: c.category.color }} />)}</div>
            {cats.map((c) => {
              const p = prev.get(c.category.id) ?? 0;
              const ch = p ? Math.round(((c.amount - p) / p) * 100) : null;
              return (
                <Link to="/activity" className="row clickable" key={c.category.id} style={{ minHeight: 46 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: c.category.color }} />
                  <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{c.category.name}</div><div className="meta">{Math.round((c.amount / total) * 100)}% {ch !== null && <span className={ch > 15 ? 'warn' : ''}>· {ch > 0 ? '+' : ''}{ch}% vs last month</span>}</div></div>
                  <div className="amt"><Money v={c.amount} /></div>
                </Link>
              );
            })}
            <div className="kv total"><span>Total personal spending</span><span className="v"><Money v={total} /></span></div>
            <Explain>Completed personal expenses in the month minus refunds of them. Excludes transfers, card payments, loan principal, work expenses you'll claim, and side-business costs.</Explain>
          </div>
        </Section>
      </div>
      <div>
        <Section title="Top merchants">
          <div className="card list">
            {merch.map((m) => <div className="row" key={m.merchant}><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{m.merchant}</div><div className="meta">{m.count} payment{m.count > 1 ? 's' : ''}</div></div><div className="amt"><Money v={m.amount} /></div></div>)}
          </div>
        </Section>
        <Section title="Recurring payments" to="/subscriptions">
          <div className="card">
            <div className="kv"><span className="k">Detected subscriptions</span><span className="v">{subs.length}</span></div>
            <div className="kv"><span className="k">Yearly cost</span><span className="v"><Money v={annual} /></span></div>
            <div className="xs faint" style={{ marginTop: 6 }}>Detected from repeated charges with the same merchant and a similar amount. doit doesn't know whether you use them, so it won't call any of them "unused".</div>
          </div>
        </Section>
      </div>
    </div>
  );
}

function IncomeTab({ month }: { month: string }) {
  const { s } = useApp();
  const series = E.monthlySeries(s, 6).slice(0, 5);
  const by = E.incomeBySource(s, month);
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  const emp = by.get('src-salary') ?? 0;
  const vals = series.map((x) => x.income);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const cv = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length) / mean;
  return (
    <div className="cols">
      <div>
        <div className="grid-2">
          <Stat k="Employment" v={<Money v={emp} compact />} d={total ? `${Math.round((emp / total) * 100)}% of income` : '—'} />
          <Stat k="Additional income" v={<Money v={total - emp} compact />} d="Consulting, workshops" />
        </div>
        <Section title="Monthly income">
          <div className="card"><Bars data={series} keys={['income']} colors={['var(--accent)']} />
            <div className="small muted" style={{ marginTop: 10 }}>Consistency: {cv < 0.1 ? 'very steady' : cv < 0.2 ? 'fairly steady' : 'varies month to month'} (variation {Math.round(cv * 100)}%)</div>
            <Explain>Coefficient of variation (standard deviation ÷ mean) of received income for the last 5 full months.</Explain>
          </div>
        </Section>
      </div>
      <div>
        <Section title="Expected vs received" to="/income">
          <div className="card list">
            {s.incomeRecords.map((r) => (
              <div className="row" key={r.id}>
                <div className="grow"><div className="title" style={{ fontWeight: 400 }}>{r.label}</div><div className="meta">{s.incomeSources.find((x) => x.id === r.sourceId)?.payer} · {fmtDate(r.dueDate)}</div></div>
                <div className="amt"><Money v={r.received} /> <span className="xs faint">/ <Money v={r.expected} compact /></span><div><span className={`badge ${r.status === 'received' ? 'good' : r.status === 'overdue' ? 'danger' : 'info'}`}>{r.status.replace(/_/g, ' ')}</span></div></div>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

function BusinessTab() {
  const { s } = useApp();
  const series = E.monthlySeries(s, 6).map((m) => ({ key: m.key, ...E.businessMonth(s, m.key) }));
  return (
    <div>
      <div className="card">
        <Bars data={series} keys={['revenue', 'expenses', 'profit']} colors={['var(--accent)', '#c7a46a', '#6b7f99']} />
        <div className="legend" style={{ marginTop: 10 }}><span><i style={{ background: 'var(--accent)' }} />Revenue</span><span><i style={{ background: '#c7a46a' }} />Expenses</span><span><i style={{ background: '#6b7f99' }} />Est. profit</span></div>
      </div>
      <Link to="/business" className="btn block" style={{ marginTop: 12 }}>Open Side business <Icon name="right" size={16} /></Link>
    </div>
  );
}

export function NetWorth() {
  const { s } = useApp();
  const nw = E.netWorth(s);
  const assets = s.accounts.filter((a) => a.active && !['credit_card', 'liability'].includes(a.type));
  const debts = s.accounts.filter((a) => ['credit_card', 'liability'].includes(a.type));
  return (
    <Page title="Net worth" back sub="What you own minus what you owe. Estimates are labelled.">
      <div className="hero" style={{ marginBottom: 14 }}>
        <div className="hero-ring" />
        <div className="label">Net worth · {fmtDate(s.today, { day: 'numeric', month: 'long', year: 'numeric' })}</div>
        <div className="big"><Money v={nw.net} /></div>
        <div className="sub">Includes <Money v={nw.estimated} compact /> of estimated values (investments, vehicle)</div>
      </div>
      <div className="cols">
        <div>
          <Section title="Assets">
            <div className="card list">
              {assets.map((a) => (
                <Link to={`/accounts/${a.id}`} className="row clickable" key={a.id}>
                  <div className="grow"><div className="title">{a.name}</div><div className="meta">{a.institution}{a.estimated && <span className="badge warn" style={{ marginLeft: 6 }}>estimate</span>}{a.restricted && <span className="badge" style={{ marginLeft: 6 }}>locked</span>}</div></div>
                  <div className="amt"><Money v={E.balance(s, a.id)} /></div>
                </Link>
              ))}
              <div className="row"><div className="grow"><div className="title">Owed to you</div><div className="meta">Loans <Money v={nw.lent} compact /> · reimbursements <Money v={nw.reimb} compact /></div></div><div className="amt good"><Money v={nw.receivables} /></div></div>
            </div>
          </Section>
        </div>
        <div>
          <Section title="Liabilities">
            <div className="card list">
              {debts.map((a) => <Link to={`/accounts/${a.id}`} className="row clickable" key={a.id}><div className="grow"><div className="title">{a.name}</div><div className="meta">{a.type === 'credit_card' ? 'Card balance incl. instalments' : 'PayLater'}</div></div><div className="amt"><Money v={E.balance(s, a.id)} /></div></Link>)}
              <Link to="/loans" className="row clickable"><div className="grow"><div className="title">Personal loans</div><div className="meta">Om Hendra</div></div><div className="amt"><Money v={-nw.owed} /></div></Link>
              {nw.unbilled > 0 && <Link to="/cards" className="row clickable"><div className="grow"><div className="title">Financing not on a card</div><div className="meta">Home Credit</div></div><div className="amt"><Money v={-nw.unbilled} /></div></Link>}
            </div>
          </Section>
          <div className="card" style={{ marginTop: 12 }}>
            <div className="kv"><span className="k">Assets (actual balances)</span><span className="v"><Money v={nw.actual} /></span></div>
            <div className="kv"><span className="k">Assets (estimated)</span><span className="v"><Money v={nw.estimated} /></span></div>
            <div className="kv"><span className="k">Receivables</span><span className="v"><Money v={nw.receivables} /></span></div>
            <div className="kv"><span className="k">Liabilities</span><span className="v"><Money v={-nw.liabilityTotal} /></span></div>
            <div className="kv total"><span>Net worth</span><span className="v"><Money v={nw.net} /></span></div>
            <Explain>Instalment purchases already sit inside card and PayLater balances, so remaining instalments aren't added again. Foreign balances use the cached rate shown in Settings; doit never invents a rate offline. Business account ({accName(s, 'biz')}) is included as an asset.</Explain>
          </div>
        </div>
      </div>
    </Page>
  );
}
