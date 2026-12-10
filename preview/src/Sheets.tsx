import { useState, type ReactNode } from 'react';
import { Icon } from '@doit/ui/icons';
import type { Transaction } from '@doit/domain/types';
import type { AddKind } from './Home';
import { accName, catOf, dayLabel, direction, iconFor, idr, time } from './data';

type SheetC = (p: { title: string; onClose: () => void; children: ReactNode }) => ReactNode;

const STATUS: Record<string, string> = { completed: 'Completed', pending: 'Pending', failed: 'Failed', cancelled: 'Cancelled' };

/** Transaction details. The edit actions are where the app's existing edit flows open; the preview saves nothing. */
export function TxSheet({ t, onClose, Sheet }: { t: Transaction; onClose: () => void; Sheet: SheetC }) {
  const [note, setNote] = useState<string | null>(null);
  const dir = direction(t);
  const name = t.merchant ?? t.description;
  const cat = catOf(t.categoryId)?.name ?? 'Uncategorised';
  const rows: [string, string][] = [
    ['Category', cat],
    ['Account', accName(t.accountId)],
    ['When', `${dayLabel(t.date)}, ${time(t.date)}`],
    ['Status', STATUS[t.status] ?? t.status],
  ];
  if (t.description && t.description !== name) rows.push(['Description', t.description]);
  if (t.notes) rows.push(['Note', t.notes]);
  const actions: [string, string][] = [['edit', 'Edit'], ['grid', 'Category'], ['layers', 'Split'], ['briefcase', 'Reimburse']];
  return (
    <Sheet title="Transaction" onClose={onClose}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Icon name={iconFor(t)} size={26} className="tx-ico" />
        <div style={{ fontSize: 16, fontWeight: 500, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</div>
      </div>
      <div className={`display num ${dir === 'in' ? 'pos' : dir === 'out' ? 'neg' : ''}`} style={{ fontSize: 40, margin: '14px 0 18px' }}>
        <span className="sr">{dir === 'in' ? 'Received' : dir === 'out' ? 'Spent' : 'Moved'} </span>
        {dir === 'in' ? '+' : dir === 'out' ? '−' : ''}{idr(t.idrAmount ?? t.amount)}
      </div>
      <dl style={{ margin: 0 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, padding: '11px 0', borderTop: '1px solid var(--line)', fontSize: 16 }}>
            <dt className="muted">{k}</dt><dd style={{ margin: 0, textAlign: 'right', fontWeight: 500 }}>{v}</dd>
          </div>
        ))}
      </dl>
      <div style={{ marginTop: 14 }}>
        {actions.map(([i, l]) => (
          <button key={l} className="tx-act" onClick={() => setNote(`Preview: opens ${l.toLowerCase()}.`)}>
            <Icon name={i} size={20} /><span>{l}</span>
          </button>
        ))}
      </div>
      <button className="tx-act" style={{ color: 'var(--neg)' }} onClick={() => setNote('Preview: nothing deleted.')}>
        <Icon name="trash" size={20} /><span>Delete</span>
      </button>
      <p className="muted" role="status" style={{ fontSize: 13, minHeight: 18, margin: '10px 0 0' }}>{note}</p>
    </Sheet>
  );
}

const ADD: Record<AddKind, { title: string; body: ReactNode }> = {
  receipt: { title: 'Scan receipt', body: <>Preview: opens the camera.</> },
  voice: { title: 'Say it', body: <>Preview: starts listening.</> },
  manual: { title: 'New transaction', body: null },
  import: { title: 'Import statements', body: null },
};

/** Stand-ins for the app's existing capture flows. They say what opens there, and save nothing. */
export function AddSheet({ kind, amount, income, cat, onClose, Sheet }: { kind: AddKind; amount?: number; income?: boolean; cat?: string; onClose: () => void; Sheet: SheetC }) {
  const c = catOf(cat);
  const a = ADD[kind];
  if (kind === 'manual') return (
    <Sheet title={income ? 'New income' : 'New expense'} onClose={onClose}>
      <div className={`display num ${income ? 'pos' : 'neg'}`} style={{ fontSize: 40, margin: '2px 0 14px' }}><span className="sr">{income ? 'Received ' : 'Spent '}</span>{income ? '+' : '−'}{idr(amount ?? 0)}</div>
      {c && <div className="row tx"><Icon name={c.icon} size={22} className="tx-ico" /><span className="t">{c.name}</span></div>}
      <p className="muted" style={{ fontSize: 16 }}>Preview: next, {c ? '' : income ? 'source, ' : 'category, '}account.</p>
    </Sheet>
  );
  return (
    <Sheet title={a.title} onClose={onClose}>
      {kind === 'import' ? <ImportBody /> : <p style={{ fontSize: 16, marginTop: 0 }}>{a.body}</p>}
    </Sheet>
  );
}

function ImportBody() {
  const [files, setFiles] = useState<File[]>([]);
  return (
    <div>
      
      <label className="drop">
        <input type="file" multiple accept=".pdf,application/pdf" onChange={(e) => setFiles([...(e.target.files ?? [])])} className="sr" />
        <Icon name="upload" size={24} className="tx-ico" />
        <span style={{ fontWeight: 500 }}>Choose statements</span>
        <span className="muted" style={{ fontSize: 13 }}>BCA PDF</span>
      </label>
      {files.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
          {files.map((f) => <li key={f.name} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--line)', fontSize: 16 }}><Icon name="file" size={18} /><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span><span className="muted num" style={{ fontSize: 13 }}>{Math.max(1, Math.round(f.size / 1024))} KB</span></li>)}
        </ul>
      )}
      <p className="muted" role="status" style={{ fontSize: 13, margin: '12px 0 0' }}>
        {files.length ? `Preview: ${files.length} picked, not read.` : 'Preview: files are not read.'}
      </p>
    </div>
  );
}
