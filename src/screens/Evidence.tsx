import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../state/store';
import * as E from '../domain/engine';
import type { InboxItem, StatementLine } from '../domain/types';
import { Icon } from '../ui/icons';
import { Page, Money, Section, Sheet, Confirm, Proto, Empty, Seg, accName, fmtDate, fmtDay, fmtTime } from '../ui/kit';

export function CaptureHub() {
  const { openCapture } = useApp();
  const base = `${location.origin}/?capture=text&q=`;
  return (
    <Page title="Pocket Capture" sub="Every way to get a transaction in. You always review before anything is saved.">
      <div className="grid grid-auto">
        {[['edit', 'Type it', 'One-handed keypad with categories and accounts', 'manual'], ['text', 'Write it', '“makan siang 75rb gopay”, parsed on your device', 'text'],
          ['mic', 'Say it', 'Device speech recognition, then the same parser', 'voice'], ['camera', 'Photo or screenshot', 'Receipts and transfer proofs, read with on-device OCR', 'photo']].map(([i, t, d, m]) => (
          <button key={m} className="card link" style={{ textAlign: 'left', display: 'flex', gap: 14, alignItems: 'center' }} onClick={() => openCapture(m)}>
            <div className="ico tint" style={{ ['--c' as string]: '#2e6a4f' }}><Icon name={i} /></div><div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>{t}</div><div className="small muted">{d}</div></div><Icon name="right" className="faint" />
          </button>
        ))}
        <Link to="/import" className="card link" style={{ display: 'flex', gap: 14, alignItems: 'center' }}><div className="ico tint" style={{ ['--c' as string]: '#1f4e9a' }}><Icon name="file" /></div><div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>PDF statement</div><div className="small muted">BCA e-statements, reconciled against what you have</div></div><Icon name="right" className="faint" /></Link>
        <Link to="/inbox" className="card link" style={{ display: 'flex', gap: 14, alignItems: 'center' }}><div className="ico tint" style={{ ['--c' as string]: '#a0705f' }}><Icon name="mail" /></div><div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>Gmail receipts</div><div className="small muted">Optional, read-only, reviewed in the inbox</div></div><Icon name="right" className="faint" /></Link>
      </div>
      <Section title="Apple Shortcuts">
        <div className="card">
          <div className="note info" style={{ marginBottom: 12 }}><Icon name="info" size={16} /><span>A web app can't add itself to the iOS Share Sheet or register Siri commands. A Shortcut you install bridges that: it asks Siri for the text and opens doit with it, ready to review.</span></div>
          <ol className="small" style={{ paddingLeft: 18, margin: 0, lineHeight: 1.7 }}>
            <li><b>Log by voice:</b> Shortcuts → New → “Dictate Text” → “URL”: <code style={{ wordBreak: 'break-all' }}>{base}[Dictated Text]</code> → “Open URLs”. Name it “Log expense”. Then: “Hey Siri, log expense”.</li>
            <li><b>Share a payment screenshot:</b> enable “Show in Share Sheet” for images → “Save to Files” (doit folder) → “Open URLs” <code>{location.origin}/capture</code>. Pick the image in Photo capture.</li>
            <li><b>Export:</b> Profile → Devices & sync → Export backup, then share the file anywhere.</li>
          </ol>
          <button className="btn sm" style={{ marginTop: 12 }} onClick={() => openCapture('text', { text: 'makan siang 75rb gopay' })}>Test the deep link</button>
        </div>
      </Section>
    </Page>
  );
}

const KIND: Record<InboxItem['kind'], { label: string; tone: string; canAdd: boolean; note?: string }> = {
  payment_success: { label: 'Payment successful', tone: 'good', canAdd: true },
  purchase_confirmation: { label: 'Purchase confirmation', tone: 'good', canAdd: true },
  pending: { label: 'Waiting for payment', tone: 'info', canAdd: false, note: "Not paid yet, so there's nothing to record. doit will match it when the payment email or statement line arrives." },
  failed: { label: 'Payment failed', tone: 'danger', canAdd: false, note: 'Failed payments are never recorded as expenses.' },
  cancelled: { label: 'Cancelled', tone: 'danger', canAdd: false, note: 'Cancelled, so no money moved.' },
  refund: { label: 'Refund', tone: 'good', canAdd: true },
  subscription: { label: 'Subscription notice', tone: 'info', canAdd: false, note: 'Used to update the subscription price, not as a transaction.' },
  invoice: { label: 'Invoice', tone: 'info', canAdd: true },
};

export function Inbox() {
  const { s, dispatch, toast, prefs } = useApp();
  const [consent, setConsent] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [err, setErr] = useState(false);
  const [tab, setTab] = useState<'new' | 'done'>('new');
  const [disc, setDisc] = useState(false);
  function connect() {
    setConsent(false); setScanning(true); setErr(false);
    setTimeout(() => { setScanning(false); if (prefs.errors) { setErr(true); return; } dispatch({ type: 'gmail', connected: true }); toast('Gmail connected (simulated)'); }, 1800);
  }
  if (!s.gmailConnected) {
    return (
      <Page title="Receipt inbox" back sub="Optional. Finds receipts in Gmail so you don't type them.">
        <div className="card" style={{ textAlign: 'center', padding: 28 }}>
          <div className="empty" style={{ padding: 0 }}><div className="art"><Icon name="mail" size={28} /></div></div>
          <h3 className="serif" style={{ fontSize: 22, marginBottom: 6 }}>Connect Gmail, read-only</h3>
          <p className="muted small" style={{ maxWidth: 420, margin: '0 auto 16px' }}>doit looks only for receipts, invoices, payment and refund emails from the last 12 months. It keeps the amount, merchant, date and reference, not the email itself. You confirm each one before it becomes a transaction.</p>
          {scanning ? <div><div className="small muted" style={{ marginBottom: 8 }}>Connecting and scanning…</div><div className="bar"><i style={{ width: '60%' }} /></div></div> : <button className="btn primary" onClick={() => setConsent(true)}><Icon name="mail" size={16} /> Connect Gmail</button>}
          {err && <div className="note danger" style={{ marginTop: 14, textAlign: 'left' }}><Icon name="alert" size={16} /><span>Couldn't reach Google. Nothing was connected and no data was read. Check your connection and try again.</span></div>}
          <div style={{ marginTop: 14 }}><Proto>Prototype: no Google account is contacted</Proto></div>
        </div>
        <Sheet open={consent} onClose={() => setConsent(false)} title="Before you connect">
          <div className="card flat">
            {[['eye', 'Read-only access (gmail.readonly)', "doit can't send, delete or change emails."], ['filter', 'Only financial emails', 'Searches known senders and receipt keywords; other emails are skipped.'], ['lock', 'Minimal storage', 'Keeps extracted fields and the message ID. Attachments are read on your device.'], ['close', 'Disconnect anytime', 'Revokes access and deletes stored tokens.']].map(([i, t, d]) => (
              <div className="row" key={t}><div className="ico sm"><Icon name={i} size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 500, whiteSpace: 'normal' }}>{t}</div><div className="meta" style={{ whiteSpace: 'normal' }}>{d}</div></div></div>
            ))}
          </div>
          <p className="xs faint">You'll continue on Google's own sign-in page to approve this. doit never sees your Google password.</p>
          <button className="btn primary block" onClick={connect}>Continue to Google</button>
        </Sheet>
      </Page>
    );
  }
  const items = s.inbox.filter((i) => (tab === 'new' ? i.state === 'new' : i.state !== 'new')).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  return (
    <Page title="Receipt inbox" back sub={<>Gmail connected · last checked today 08:12 · {s.inbox.filter((i) => i.state === 'new').length} to review <Proto /></>} actions={<button className="btn sm" onClick={() => setDisc(true)}>Disconnect</button>}>
      <Seg label="Inbox" value={tab} onChange={setTab} options={[{ value: 'new', label: 'To review' }, { value: 'done', label: 'Handled' }]} />
      {items.length === 0 ? <Empty icon="inbox" title={tab === 'new' ? 'All caught up' : 'Nothing handled yet'} body="New receipts appear here after each incremental check." /> : (
        <div className="grid" style={{ marginTop: 12 }}>
          {items.map((i) => <InboxCard key={i.id} i={i} />)}
        </div>
      )}
      <Confirm open={disc} onClose={() => setDisc(false)} title="Disconnect Gmail?" confirm="Disconnect" danger body="doit stops checking your email and deletes its access token. Transactions you already confirmed stay." onConfirm={() => dispatch({ type: 'gmail', connected: false })} />
    </Page>
  );
}

function InboxCard({ i }: { i: InboxItem }) {
  const { s, dispatch, toast } = useApp();
  const k = KIND[i.kind];
  const match = i.matchTxId ? s.transactions.find((t) => t.id === i.matchTxId) : undefined;
  return (
    <div className="card" style={i.state !== 'new' ? { opacity: 0.7 } : undefined}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}><div style={{ fontWeight: 500 }}>{i.merchant}</div><div className="xs muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.subject}</div></div>
        <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 600, textDecoration: ['failed', 'cancelled'].includes(i.kind) ? 'line-through' : undefined }}><Money v={i.amount} /></div><span className={`badge ${k.tone}`}>{k.label}</span></div>
      </div>
      <div className="xs faint" style={{ marginTop: 6 }}>{fmtDay(i.receivedAt)} {fmtTime(i.receivedAt)} · {i.from}{i.paymentMethod ? ` · ${i.paymentMethod}` : ''}{i.reference ? ` · ref ${i.reference}` : ''} · {i.confidence} confidence</div>
      {k.note && <div className="note" style={{ marginTop: 10 }}><Icon name="info" size={16} />{k.note}</div>}
      {match && i.state === 'new' && <div className="note good" style={{ marginTop: 10 }}><Icon name="link" size={16} /><span>Matches “{match.merchant} · {match.description}” on {fmtDay(match.date)} (same amount, merchant and day). Linking adds this email as evidence without creating a second transaction.</span></div>}
      {i.state === 'new' ? (
        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {match ? <button className="btn primary sm" onClick={() => { dispatch({ type: 'inbox', id: i.id, action: 'link' }); toast('Linked as evidence'); }}>Link to existing</button>
            : k.canAdd && <button className="btn primary sm" onClick={() => { dispatch({ type: 'inbox', id: i.id, action: 'add' }); toast(`Added to ${accName(s, i.suggestedAccount ?? 'bca')}`); }}>Add as expense · {accName(s, i.suggestedAccount ?? 'bca')}</button>}
          <button className="btn sm" onClick={() => dispatch({ type: 'inbox', id: i.id, action: 'dismiss' })}>{k.canAdd ? 'Ignore' : 'Got it'}</button>
        </div>
      ) : (
        <div className="xs muted" style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>{i.state === 'added' ? 'Added as a transaction' : i.state === 'linked' ? 'Linked as evidence' : 'Dismissed'} <button className="btn ghost sm" onClick={() => dispatch({ type: 'inbox', id: i.id, action: 'restore' })}>Undo</button></div>
      )}
    </div>
  );
}

export function Import() {
  const { s, dispatch, prefs } = useApp();
  const nav = useNavigate();
  const [bank, setBank] = useState('BCA');
  const [stage, setStage] = useState<'pick' | 'reading' | 'error'>(s.statement.state === 'none' ? 'pick' : 'pick');
  const [step, setStep] = useState('');
  function go() {
    setStage('reading');
    const steps = ['Opening PDF on this device', 'Reading text layer (PDF.js)', 'Detecting BCA e-statement layout', 'Extracting 18 lines', 'Matching against your transactions'];
    steps.forEach((t, i) => setTimeout(() => setStep(t), i * 450));
    setTimeout(() => {
      if (prefs.errors) { setStage('error'); return; }
      dispatch({ type: 'statementParse' }); nav('/reconcile');
    }, steps.length * 450 + 200);
  }
  return (
    <Page title="Import statement" back sub="Statements check and enrich what you already have. They don't blindly add duplicates.">
      {s.statement.state !== 'none' && <div className="note good" style={{ marginBottom: 12 }}><Icon name="check" size={16} /><span>{s.statement.fileName} is {s.statement.state === 'reconciled' ? 'reconciled' : 'parsed and waiting for review'}. <Link to="/reconcile" className="good" style={{ textDecoration: 'underline' }}>Open</Link></span></div>}
      <div className="card">
        <div className="field"><span>Bank</span>
          <div className="chips">{['BCA', 'Mandiri', 'BRI', 'BNI'].map((b) => <button key={b} className={`chip ${bank === b ? 'on' : ''}`} disabled={b !== 'BCA'} onClick={() => setBank(b)} style={b !== 'BCA' ? { opacity: 0.5 } : undefined}>{b}{b !== 'BCA' && ' · soon'}</button>)}</div>
        </div>
        <div className="field"><span>Into account</span><select className="input" defaultValue="bca">{s.accounts.filter((a) => a.institution === 'BCA' && a.type !== 'credit_card').map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        {stage === 'pick' && (
          <>
            <label className="card flat" style={{ display: 'grid', placeItems: 'center', gap: 6, padding: 26, borderStyle: 'dashed', cursor: 'pointer', textAlign: 'center' }}>
              <Icon name="file" size={28} className="muted" /><span style={{ fontWeight: 500 }}>Choose a BCA e-statement PDF</span><span className="small muted">Text PDFs are read directly; scanned PDFs use on-device OCR</span>
              <input type="file" accept="application/pdf" className="sr" onChange={(e) => e.target.files?.[0] && go()} />
            </label>
            <button className="btn block" style={{ marginTop: 10 }} onClick={go}>Use sample: BCA_eStatement_Nov2026.pdf <Proto>sample</Proto></button>
          </>
        )}
        {stage === 'reading' && <div style={{ padding: '18px 0' }}><div className="small muted" style={{ marginBottom: 8 }}>{step}…</div><div className="bar"><i style={{ width: '70%' }} /></div></div>}
        {stage === 'error' && (
          <div className="note danger" style={{ flexDirection: 'column' }}>
            <b>This doesn't look like a BCA e-statement.</b>
            <span>We couldn't find the account number and transaction table. If it's a photo or scan, try the original PDF from KlikBCA or myBCA. Nothing was imported.</span>
            <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setStage('pick')}>Try another file</button>
          </div>
        )}
        <div className="xs faint" style={{ marginTop: 12 }}>The PDF stays on your device and is kept as evidence for the transactions it confirms. <Proto /></div>
      </div>
    </Page>
  );
}

export function Reconcile() {
  const { s, dispatch, toast } = useApp();
  const [confirm, setConfirm] = useState(false);
  const st = s.statement;
  if (st.state === 'none') return <Page title="Reconcile" back><Empty icon="check" title="Nothing to reconcile" body="Import a bank statement to compare it with your records." action={<Link className="btn primary" to="/import">Import statement</Link>} /></Page>;
  const by = (r: StatementLine['result']) => st.lines.filter((l) => l.result === r);
  const doitClose = s.accounts.find((a) => a.id === st.account)!.openingBalance + s.transactions.filter((t) => t.date < '2026-12-01').reduce((a, t) => a + E.accountDelta(t, st.account), 0);
  const diff = st.closing - doitClose;
  const done = st.state === 'reconciled';
  const groups: [StatementLine['result'], string, string][] = [['new', 'New — not in doit yet', 'Accept to add them as transactions.'], ['duplicate', 'Possible duplicates', 'Looks like something you already recorded, maybe on another account.'], ['missing', 'In doit, not on the statement', 'Check whether it was paid from another account.'], ['matched', 'Matched', 'Already recorded. The statement is added as evidence.']];
  return (
    <Page title="Reconcile" back sub={<>{st.fileName} · {st.period} · {accName(s, st.account)}</>}>
      <div className="grid-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
        {[['Matched', by('matched').length, 'good'], ['New', by('new').length, 'info'], ['Possible duplicates', by('duplicate').length, 'warn'], ['Missing', by('missing').length, 'warn']].map(([l, n, t]) => <div className="card tight" key={l as string}><div className="xs muted">{l}</div><div style={{ fontWeight: 600, fontSize: 20 }} className={t as string}>{n}</div></div>)}
      </div>
      <div className="card" style={{ marginTop: 12 }}>
        <div className="kv"><span className="k">Statement closing balance</span><span className="v"><Money v={st.closing} /></span></div>
        <div className="kv"><span className="k">doit balance on 30 Nov</span><span className="v"><Money v={doitClose} /></span></div>
        <div className="kv total"><span>Difference</span><span className={`v ${diff ? 'warn' : 'good'}`}><Money v={diff} sign /></span></div>
        {diff !== 0 && <div className="xs muted" style={{ marginTop: 6 }}>Explained by the lines below: new items not yet in doit, a repayment recorded on GoPay that arrived in BCA, and a payment doit has on BCA that isn't on the statement. Fix them and the difference closes.</div>}
      </div>
      {done && <div className="note good" style={{ marginTop: 12 }}><Icon name="check" size={16} /> Reconciled. Statement kept as evidence on matched transactions.</div>}
      {groups.map(([r, title, hint]) => by(r).length > 0 && (
        <Section title={title} key={r}>
          <div className="xs faint" style={{ margin: '-6px 2px 8px' }}>{hint}</div>
          <div className="card list">
            {by(r).slice(0, r === 'matched' ? 6 : 50).map((l) => {
              const tx = l.matchTxId ? s.transactions.find((t) => t.id === l.matchTxId) : undefined;
              return (
                <div className="row" key={l.id} style={{ alignItems: 'flex-start' }}>
                  <div className="grow">
                    <div className="title" style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12.5, whiteSpace: 'normal' }}>{l.description}</div>
                    <div className="meta">{fmtDate(l.date)}{l.confidence ? ` · ${l.confidence} confidence` : ''}{tx ? ` · ${r === 'duplicate' ? 'similar to' : 'matches'} “${tx.description}” (${accName(s, tx.accountId)})` : ''}{l.suggestedKind ? ` · suggested: ${l.suggestedKind.replace(/_/g, ' ')}` : ''}</div>
                  </div>
                  <div className="amt">
                    <Money v={l.credit ? l.credit : -l.debit} sign className={l.credit ? 'good' : ''} />
                    {!done && r !== 'missing' && (
                      <div style={{ display: 'flex', gap: 4, marginTop: 4, justifyContent: 'flex-end' }}>
                        <button className={`btn sm ${l.decision === 'accept' ? 'primary' : ''}`} style={{ minHeight: 28, padding: '2px 8px' }} onClick={() => dispatch({ type: 'statementDecision', lineId: l.id, decision: 'accept' })} aria-pressed={l.decision === 'accept'}>{r === 'duplicate' ? 'Same' : r === 'new' ? 'Add' : 'OK'}</button>
                        <button className={`btn sm ${l.decision === 'skip' ? 'primary' : ''}`} style={{ minHeight: 28, padding: '2px 8px' }} onClick={() => dispatch({ type: 'statementDecision', lineId: l.id, decision: 'skip' })} aria-pressed={l.decision === 'skip'}>{r === 'duplicate' ? 'Different' : 'Skip'}</button>
                      </div>
                    )}
                    {r === 'missing' && tx && <Link className="btn ghost sm" to={`/activity/${tx.id}`}>Open</Link>}
                  </div>
                </div>
              );
            })}
            {r === 'matched' && by('matched').length > 6 && <div className="xs faint" style={{ padding: '8px 0' }}>+ {by('matched').length - 6} more matched lines</div>}
          </div>
        </Section>
      ))}
      {!done && (
        <>
          <div className="xs faint" style={{ margin: '14px 4px' }}>“Same” on a duplicate moves that repayment to {accName(s, st.account)} and links the statement line, without adding money twice. “Different” adds nothing.</div>
          <button className="btn primary block" onClick={() => setConfirm(true)}>Finish reconciliation</button>
        </>
      )}
      <Confirm open={confirm} onClose={() => setConfirm(false)} title="Apply these decisions?" confirm="Apply"
        body={<>{st.lines.filter((l) => l.result === 'new' && l.decision === 'accept').length} new transactions will be added, {st.lines.filter((l) => l.result === 'matched' && l.decision === 'accept').length} matches confirmed, and {st.lines.filter((l) => l.result === 'duplicate' && l.decision === 'accept').length} duplicate resolved. Lines you skipped or left undecided are not added.</>}
        onConfirm={() => { dispatch({ type: 'statementConfirm' }); toast('Statement reconciled'); }} />
    </Page>
  );
}
