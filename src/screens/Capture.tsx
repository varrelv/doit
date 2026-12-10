import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, opId } from '../state/store';
import { uid } from '../state/reducer';
import { parseCapture, type Parsed } from '../domain/parse';
import type { Classification, EvidenceSource } from '../domain/types';
import * as E from '../domain/engine';
import { Icon } from '../ui/icons';
import { Sheet, Seg, Money, Field, Proto, fmtDay } from '../ui/kit';

type Mode = 'manual' | 'text' | 'voice' | 'photo';
type Kind = 'expense' | 'income' | 'transfer';

interface Draft { kind: Kind; amount: number; categoryId?: string; accountId: string; toAccountId: string; merchant: string; date: string; note: string; cls: Classification; source: EvidenceSource; confidence?: Parsed['confidence']; evidenceLabel?: string }

export function CaptureSheet() {
  const { capture, closeCapture } = useApp();
  return (
    <Sheet open={capture.open} onClose={closeCapture} title="Capture">
      {capture.open && <CaptureBody initialMode={(capture.mode as Mode) ?? 'manual'} preset={capture.preset} />}
    </Sheet>
  );
}

function CaptureBody({ initialMode, preset }: { initialMode: Mode; preset?: Record<string, string> }) {
  const { s } = useApp();
  const [mode, setMode] = useState<Mode>(initialMode);
  const blank: Draft = { kind: 'expense', amount: 0, accountId: 'gopay', toAccountId: 'jago', merchant: '', date: s.today, note: '', cls: 'personal', source: 'manual' };
  const [draft, setDraft] = useState<Draft>(blank);
  const [review, setReview] = useState(false);
  const nav = useNavigate();
  const { closeCapture } = useApp();

  function fromParsed(p: Parsed, source: EvidenceSource, label: string) {
    setDraft({ ...blank, kind: p.kind === 'income' ? 'income' : 'expense', amount: p.amount ?? 0, categoryId: p.categoryId, accountId: p.accountId ?? (p.kind === 'income' ? 'bca' : 'gopay'), merchant: p.merchant ?? '', note: p.description, source, confidence: p.confidence, evidenceLabel: label });
    setReview(true);
    setMode('manual');
  }

  return (
    <div>
      {!review && (
        <div style={{ marginBottom: 14 }}>
          <Seg label="Capture method" value={mode} onChange={(m) => { if ((m as string) === 'pdf') return; setMode(m); }} options={[
            { value: 'manual', label: <><Icon name="edit" size={15} /> Type</> }, { value: 'text', label: <><Icon name="text" size={15} /> Text</> },
            { value: 'voice', label: <><Icon name="mic" size={15} /> Voice</> }, { value: 'photo', label: <><Icon name="camera" size={15} /> Photo</> },
          ]} />
          <button className="btn ghost sm" style={{ marginTop: 6 }} onClick={() => { closeCapture(); nav('/import'); }}><Icon name="file" size={15} /> Import a PDF statement instead</button>
        </div>
      )}
      {mode === 'manual' && <ManualForm draft={draft} setDraft={setDraft} review={review} />}
      {mode === 'text' && <TextCapture initial={preset?.text} onParsed={(p, t) => fromParsed(p, 'text', `Text: "${t}"`)} />}
      {mode === 'voice' && <VoiceCapture onParsed={(p, t) => fromParsed(p, 'voice', `Voice: "${t}"`)} />}
      {mode === 'photo' && <PhotoCapture onParsed={(p) => fromParsed(p, 'receipt', 'Receipt photo (on-device OCR)')} />}
    </div>
  );
}

function ManualForm({ draft, setDraft, review }: { draft: Draft; setDraft: (d: Draft) => void; review: boolean }) {
  const { s, dispatch, toast, closeCapture, online } = useApp();
  const set = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const press = (k: string) => {
    const cur = String(draft.amount || '');
    const next = k === '⌫' ? cur.slice(0, -1) : k === '000' ? (cur ? cur + '000' : '') : cur + k;
    set({ amount: Math.min(Number(next || 0), 999_999_999_999) });
  };
  // Selected category first so a pre-filled choice is always visible on narrow screens.
  const cats = s.categories.filter((c) => (draft.kind === 'income' ? c.group === 'income' : ['essential', 'lifestyle'].includes(c.group)))
    .sort((a, b) => Number(b.id === draft.categoryId) - Number(a.id === draft.categoryId));
  const personal = s.accounts.filter((a) => a.active && a.scope === 'personal' && a.type !== 'investment' && a.type !== 'asset');
  const dupe = draft.amount ? s.transactions.find((t) => !t.deletedAt && t.amount === draft.amount && t.date.startsWith(draft.date) && (!draft.merchant || t.merchant === draft.merchant)) : undefined;
  const [deadline, setDeadline] = useState(E.addDays(s.today, 7));

  function save() {
    const id = uid('t');
    const kind = draft.kind === 'transfer' ? 'transfer' : draft.kind;
    dispatch({ type: 'addTx', opId: opId(), tx: {
      id, date: `${draft.date}T${new Date().toTimeString().slice(0, 5)}`, kind, amount: draft.amount, currency: 'IDR', accountId: draft.accountId,
      toAccountId: draft.kind === 'transfer' ? draft.toAccountId : undefined, merchant: draft.merchant || undefined, description: draft.note || (draft.kind === 'transfer' ? 'Transfer' : draft.merchant || s.categories.find((c) => c.id === draft.categoryId)?.name || 'Expense'),
      categoryId: draft.kind === 'transfer' ? undefined : draft.categoryId, status: 'completed', classification: draft.kind === 'expense' ? draft.cls : 'personal',
      evidence: [{ id: uid('ev'), source: draft.source, label: draft.evidenceLabel ?? 'Entered manually', capturedAt: s.today }],
    } });
    if (draft.kind === 'expense' && draft.cls === 'work_reimbursable') dispatch({ type: 'markReimbursable', txId: id, deadline, employer: 'PT Nusantara Digital', purpose: draft.note || draft.merchant || 'Work expense' });
    toast(online ? 'Saved' : 'Saved on this device · will sync later');
    closeCapture();
  }

  return (
    <div>
      {review && draft.confidence && (
        <div className={`note ${draft.confidence === 'high' ? 'good' : draft.confidence === 'medium' ? 'warn' : 'danger'}`} style={{ marginBottom: 12 }}>
          <Icon name={draft.confidence === 'high' ? 'check' : 'alert'} size={16} />
          <span>{draft.confidence === 'high' ? 'High confidence. Check it once and save.' : draft.confidence === 'medium' ? 'Medium confidence: please review the highlighted details.' : 'Low confidence: some details are missing. Please fill them in.'} Nothing is saved until you confirm.</span>
        </div>
      )}
      <Seg label="Type" value={draft.kind} onChange={(k) => set({ kind: k, categoryId: undefined, accountId: k === 'income' ? 'bca' : draft.accountId })} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }, { value: 'transfer', label: 'Transfer' }]} />
      <div className="amount-display" aria-live="polite" style={!draft.amount ? { color: 'var(--faint)' } : undefined}><Money v={draft.amount} /></div>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', '⌫'].map((k) => <button key={k} onClick={() => press(k)} aria-label={k === '⌫' ? 'Delete digit' : k}>{k}</button>)}
      </div>
      {draft.kind !== 'transfer' && (
        <div className="chips scroll" style={{ marginBottom: 12, outline: review && !draft.categoryId ? '2px solid var(--warn)' : undefined, borderRadius: 12 }}>
          {cats.map((c) => <button key={c.id} className={`chip ${draft.categoryId === c.id ? 'on' : ''}`} onClick={() => set({ categoryId: c.id })}><Icon name={c.icon} size={14} /> {c.name}</button>)}
        </div>
      )}
      <div className="grid-2">
        <Field label={draft.kind === 'transfer' ? 'From' : draft.kind === 'income' ? 'Into' : 'Paid with'}>
          <select className="input" value={draft.accountId} onChange={(e) => set({ accountId: e.target.value })}>{personal.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
        {draft.kind === 'transfer' ? (
          <Field label="To"><select className="input" value={draft.toAccountId} onChange={(e) => set({ toAccountId: e.target.value })}>{s.accounts.filter((a) => a.id !== draft.accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        ) : (
          <Field label={draft.kind === 'income' ? 'From (payer)' : 'Merchant'}><input className="input" value={draft.merchant} onChange={(e) => set({ merchant: e.target.value })} placeholder={draft.kind === 'income' ? 'Studio Kala' : 'Kopi Kenangan'} /></Field>
        )}
      </div>
      {draft.kind === 'expense' && (
        <Field label="Expense type">
          <Seg label="Expense type" value={draft.cls} onChange={(c) => set({ cls: c })} options={[{ value: 'personal', label: 'Personal' }, { value: 'work_reimbursable', label: 'Work · claim' }, { value: 'work_non_reimbursable', label: 'Work · own cost' }]} />
        </Field>
      )}
      {draft.kind === 'expense' && draft.cls === 'work_reimbursable' && (
        <div className="note warn" style={{ marginBottom: 12, flexDirection: 'column' }}>
          <span>A claim will be created and linked to this expense. It won't count in your personal spending.</span>
          <label className="small" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>Submit by <input type="date" className="input" style={{ maxWidth: 170, minHeight: 36 }} value={deadline} onChange={(e) => setDeadline(e.target.value)} /></label>
        </div>
      )}
      {draft.kind === 'transfer' && <div className="note" style={{ marginBottom: 12 }}><Icon name="swap" size={16} /> Between your own accounts: not spending, not income.</div>}
      <div className="grid-2">
        <Field label="Date"><input type="date" className="input" value={draft.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Note"><input className="input" value={draft.note} onChange={(e) => set({ note: e.target.value })} placeholder="Optional" /></Field>
      </div>
      {dupe && <div className="note warn" style={{ marginBottom: 12 }}><Icon name="alert" size={16} /><span>Looks like a possible duplicate of “{dupe.merchant ?? dupe.description}” on {fmtDay(dupe.date)} (same amount). Save anyway only if it's a separate payment.</span></div>}
      <div className="sheet-foot">
        <button className="btn primary block" disabled={!draft.amount || (draft.kind !== 'transfer' && !draft.categoryId) || (draft.kind === 'transfer' && draft.accountId === draft.toAccountId)} onClick={save}>
          {review ? 'Confirm & save' : 'Save'}{draft.amount ? <> <Money v={draft.amount} /></> : null}
        </button>
        {!!draft.amount && draft.kind !== 'transfer' && !draft.categoryId && <div className="xs muted" style={{ textAlign: 'center', marginTop: 6 }}>Pick a category to save</div>}
      </div>
    </div>
  );
}

function TextCapture({ onParsed, initial }: { onParsed: (p: Parsed, t: string) => void; initial?: string }) {
  const { s } = useApp();
  const [t, setT] = useState(initial ?? '');
  const p = t ? parseCapture(t) : null;
  return (
    <div>
      <Field label="Type it the way you'd say it" hint="Parsed on this device with fixed rules. No AI service is used.">
        <textarea className="input" rows={3} value={t} onChange={(e) => setT(e.target.value)} placeholder="makan siang 75rb gopay" autoFocus />
      </Field>
      <div className="chips" style={{ marginBottom: 14 }}>
        {['makan siang 75rb gopay', 'kopi tuku 38rb', 'grab ke kantor 42.500 gopay', 'token PLN 200rb bca', 'fee workshop 3jt masuk jago'].map((x) => <button key={x} className="chip" onClick={() => setT(x)}>{x}</button>)}
      </div>
      {p && (
        <div className="card flat" style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><span className="small muted">Understood</span><span className={`badge ${p.confidence === 'high' ? 'good' : p.confidence === 'medium' ? 'warn' : 'danger'}`}>{p.confidence} confidence</span></div>
          <div className="kv small"><span className="k">Amount</span><span className="v">{p.amount !== null ? <Money v={p.amount} /> : '—'}</span></div>
          <div className="kv small"><span className="k">Type</span><span className="v">{p.kind}</span></div>
          <div className="kv small"><span className="k">Category</span><span className="v">{s.categories.find((c) => c.id === p.categoryId)?.name ?? '—'}</span></div>
          <div className="kv small"><span className="k">Account</span><span className="v">{s.accounts.find((a) => a.id === p.accountId)?.name ?? '—'}</span></div>
          {p.merchant && <div className="kv small"><span className="k">Merchant</span><span className="v">{p.merchant}</span></div>}
        </div>
      )}
      <button className="btn primary block" disabled={!p || p.amount === null} onClick={() => p && onParsed(p, t)}>Review</button>
    </div>
  );
}

function VoiceCapture({ onParsed }: { onParsed: (p: Parsed, t: string) => void }) {
  type SR = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };
  const Ctor = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
  const [listening, setListening] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const rec = useRef<SR | null>(null);
  useEffect(() => () => rec.current?.stop(), []);
  function start() {
    if (!Ctor) return;
    setErr('');
    const r = new Ctor(); r.lang = 'id-ID'; r.interimResults = true;
    r.onresult = (e) => setText(Array.from(e.results).map((x) => x[0].transcript).join(' '));
    r.onend = () => setListening(false);
    r.onerror = () => { setErr('Microphone unavailable or permission denied. You can type instead.'); setListening(false); };
    rec.current = r; r.start(); setListening(true);
  }
  return (
    <div style={{ textAlign: 'center' }}>
      <button className="btn" style={{ width: 96, height: 96, borderRadius: 48, margin: '8px auto 12px', background: listening ? 'var(--accent)' : 'var(--surface)', color: listening ? 'var(--accent-ink)' : undefined }}
        onClick={() => (listening ? rec.current?.stop() : start())} disabled={!Ctor} aria-label={listening ? 'Stop listening' : 'Start listening'}><Icon name="mic" size={34} /></button>
      <div className="small muted" style={{ marginBottom: 10 }}>{Ctor ? (listening ? 'Listening… say “makan siang tujuh puluh lima ribu pakai gopay”' : 'Tap and speak') : "This browser doesn't offer speech recognition."}</div>
      {Ctor && <div className="xs faint" style={{ marginBottom: 12 }}>Uses your device's built-in speech recognition. On iPhone, Apple may process audio on its servers.</div>}
      {err && <div className="note danger" style={{ marginBottom: 12 }}>{err}</div>}
      <textarea className="input" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Transcript appears here" aria-label="Transcript" />
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" onClick={() => setText('Hey Siri, log an expense of 75 thousand rupiah for lunch with GoPay')}>Use a sample <Proto>sample</Proto></button>
        <button className="btn primary" style={{ flex: 1 }} disabled={!text} onClick={() => onParsed(parseCapture(text), text)}>Review</button>
      </div>
    </div>
  );
}

function PhotoCapture({ onParsed }: { onParsed: (p: Parsed) => void }) {
  const { prefs } = useApp();
  const [stage, setStage] = useState<'pick' | 'reading' | 'error'>('pick');
  const [file, setFile] = useState<string>('');
  const [progress, setProgress] = useState(0);
  function go(name: string) {
    setFile(name); setStage('reading'); setProgress(0);
    let p = 0;
    const iv = setInterval(() => {
      p += 17; setProgress(Math.min(100, p));
      if (p >= 100) {
        clearInterval(iv);
        if (prefs.errors) { setStage('error'); return; }
        onParsed({ amount: 86_500, categoryId: 'groceries', accountId: undefined, merchant: 'Indomaret', kind: 'expense', description: 'Indomaret Setiabudi — receipt', confidence: 'medium', found: ['amount', 'merchant', 'category'] });
      }
    }, 220);
  }
  return (
    <div>
      {stage === 'pick' && (
        <>
          <label className="card flat" style={{ display: 'grid', placeItems: 'center', gap: 8, padding: 28, borderStyle: 'dashed', cursor: 'pointer', textAlign: 'center' }}>
            <Icon name="camera" size={30} className="muted" />
            <span style={{ fontWeight: 500 }}>Take a photo or choose a screenshot</span>
            <span className="small muted">Receipts, transfer confirmations, e-wallet screenshots</span>
            <input type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => e.target.files?.[0] && go(e.target.files[0].name)} />
          </label>
          <button className="btn block" style={{ marginTop: 10 }} onClick={() => go('sample-struk-indomaret.jpg')}>Try a sample receipt <Proto>sample</Proto></button>
          <p className="xs faint" style={{ marginTop: 10 }}>Text is read on this device (Tesseract OCR in the full app). The image never leaves your phone unless you attach it as evidence. <Proto /></p>
        </>
      )}
      {stage === 'reading' && (
        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          <div className="small muted" style={{ marginBottom: 10 }}>Reading {file} on this device…</div>
          <div className="bar"><i style={{ width: `${progress}%` }} /></div>
        </div>
      )}
      {stage === 'error' && (
        <div className="note danger" style={{ flexDirection: 'column' }}>
          <b>Couldn't read this image.</b>
          <span>The photo may be blurry or too dark. Nothing was saved. Try again in better light, or type the details.</span>
          <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setStage('pick')}>Try again</button>
        </div>
      )}
    </div>
  );
}
