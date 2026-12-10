import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../state/store';
import { NAV } from '../nav';
import { Icon, Logo } from '../ui/icons';
import { Page, Section, Switch, Seg, Confirm, Sheet, fmtDay, fmtTime, Proto, Money } from '../ui/kit';
import * as E from '../domain/engine';

export function Profile() {
  const { s, prefs, setPrefs, resetData } = useApp();
  const [reset, setReset] = useState(false);
  return (
    <Page title="Profile">
      <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <div className="ico" style={{ width: 52, height: 52, borderRadius: 18, fontFamily: 'var(--serif)', fontSize: 22, color: 'var(--accent)', background: 'var(--accent-soft)' }}>{s.user.name[0]}</div>
        <div style={{ flex: 1 }}><div style={{ fontWeight: 600 }}>{s.user.name}</div><div className="small muted">{s.user.email} · IDR · Asia/Jakarta</div></div>
        <Link to="/settings" className="icon-btn" aria-label="Settings"><Icon name="settings" size={18} /></Link>
      </div>
      <div className="cols">
        <div>
          {NAV.filter((g) => g.group !== 'You' && g.group !== 'Overview').map((g) => (
            <Section title={g.group} key={g.group}>
              <div className="card list">
                {g.items.map((i) => <Link key={i.to} to={i.to} className="row clickable"><div className="ico sm"><Icon name={i.icon} size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{i.label}</div></div><Icon name="right" size={16} className="faint" /></Link>)}
              </div>
            </Section>
          ))}
        </div>
        <div>
          <Section title="Privacy & devices">
            <div className="card list">
              <Link to="/devices" className="row clickable"><div className="ico sm"><Icon name="sync" size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Devices, sync & backup</div><div className="meta">{s.devices.filter((d) => !d.revoked).length} devices · {s.conflicts.length ? `${s.conflicts.length} conflict to review` : 'all synced'}</div></div><Icon name="right" size={16} className="faint" /></Link>
              <Link to="/settings" className="row clickable"><div className="ico sm"><Icon name="settings" size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Settings</div><div className="meta">Theme, payday, currency, notifications</div></div><Icon name="right" size={16} className="faint" /></Link>
              <div className="row"><div className="ico sm"><Icon name="eyeoff" size={16} /></div><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Hide amounts</div><div className="meta">Blur numbers in public</div></div><Switch on={prefs.hideAmounts} onChange={(v) => setPrefs({ hideAmounts: v })} label="Hide amounts" /></div>
            </div>
          </Section>
          <Section title="Prototype lab">
            <div className="card">
              <p className="small muted" style={{ marginTop: 0 }}>Controls for reviewing states. Not part of the product.</p>
              <div className="row"><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Theme</div></div><div style={{ width: 210 }}><Seg label="Theme" value={prefs.theme} onChange={(v) => setPrefs({ theme: v })} options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div></div>
              {([['offline', 'Simulate offline', 'Changes queue locally; sync waits'], ['loading', 'Show loading states', 'Skeletons on Home, Activity, Insights'], ['errors', 'Simulate failures', 'OCR, Gmail and import errors'], ['empty', 'New-user (empty) data', 'See onboarding and empty states'], ['weekendMode', 'Weekend Mode card', 'Friday-style weekend summary on Home']] as const).map(([k, t, d]) => (
                <div className="row" key={k}><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{t}</div><div className="meta">{d}</div></div><Switch on={prefs[k]} onChange={(v) => setPrefs({ [k]: v })} label={t} /></div>
              ))}
              <button className="btn block danger" style={{ marginTop: 10 }} onClick={() => setReset(true)}>Reset sample data</button>
            </div>
          </Section>
          <div style={{ textAlign: 'center', margin: '28px 0 8px' }}><Logo size={34} /><div className="xs faint" style={{ marginTop: 6 }}>Enjoy your money. Understand your money. Plan what comes next.</div><div className="xs faint">Prototype 0.0.1 · all data is sample data</div></div>
        </div>
      </div>
      <Confirm open={reset} onClose={() => setReset(false)} title="Reset sample data?" danger confirm="Reset" body="Everything you've changed in this prototype goes back to the original sample data." onConfirm={resetData} />
    </Page>
  );
}

export function More() {
  return (
    <Page title="Everything" back>
      {NAV.map((g) => (
        <Section title={g.group} key={g.group}>
          <div className="grid-3">{g.items.map((i) => <Link key={i.to} to={i.to} className="tile"><Icon name={i.icon} size={20} className="muted" /><span className="t">{i.label}</span></Link>)}</div>
        </Section>
      ))}
    </Page>
  );
}

export function Settings() {
  const { s, prefs, setPrefs } = useApp();
  const stale = (d: string) => E.daysBetween(d, s.today) > 3;
  return (
    <Page title="Settings" back>
      <div className="cols">
        <div>
          <Section title="Appearance">
            <div className="card">
              <div className="field"><span>Theme</span><Seg label="Theme" value={prefs.theme} onChange={(v) => setPrefs({ theme: v })} options={[{ value: 'system', label: 'Match device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} /></div>
              <div className="row"><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Reduce glass effects</div><div className="meta">Solid surfaces instead of frosted ones</div></div><Switch on={prefs.reduceGlass} onChange={(v) => setPrefs({ reduceGlass: v })} label="Reduce glass" /></div>
              <div className="row"><div className="grow"><div className="title" style={{ fontWeight: 400 }}>Motion</div><div className="meta">Follows your device's Reduce Motion setting</div></div><span className="badge">System</span></div>
            </div>
          </Section>
          <Section title="Money">
            <div className="card">
              <div className="kv"><span className="k">Main currency</span><span className="v">IDR (Rp)</span></div>
              <div className="kv"><span className="k">Language & formats</span><span className="v">Indonesia · 1.250.000 · 10 Des 2026</span></div>
              <div className="kv"><span className="k">Time zone</span><span className="v">Asia/Jakarta (WIB)</span></div>
              <div className="kv"><span className="k">Payday</span><span className="v">25th of each month</span></div>
              <div className="kv"><span className="k">Weekend starts</span><span className="v">Friday evening</span></div>
              <div className="kv"><span className="k">Work expenses in personal reports</span><span className="v">Hidden by default</span></div>
              <div className="kv"><span className="k">Business expenses in personal reports</span><span className="v">Hidden by default</span></div>
            </div>
          </Section>
        </div>
        <div>
          <Section title="Exchange rates">
            <div className="card list">
              {s.rates.map((r) => (
                <div className="row" key={r.currency}>
                  <div className="grow"><div className="title">1 {r.currency} = Rp {r.idrPerUnit.replace('.', ',')}</div><div className="meta">{r.source} · {fmtDay(r.date)}</div></div>
                  {stale(r.date) ? <span className="badge warn">cached · {E.daysBetween(r.date, s.today)} days old</span> : <span className="badge good">today</span>}
                </div>
              ))}
            </div>
            <p className="xs faint" style={{ margin: '6px 4px' }}>Rates are cached with their source and date. Offline, doit uses the last cached rate and labels it, and never makes one up. <Proto /></p>
          </Section>
          <Section title="Notifications">
            <div className="card">
              <div className="note info"><Icon name="info" size={16} /><span>Reminders (bills, claims, loans) always appear in the app. Push notifications on iPhone require adding doit to the Home Screen (iOS 16.4+) and a push service, planned for the full build. A web app can't schedule notifications on iPhone by itself.</span></div>
              {[['Card & bill due dates', true], ['Reimbursement deadlines', true], ['Loan repayments (both ways)', true], ['Weekend Mode on Fridays', true], ['Unusual spending', false]].map(([t, on]) => (
                <div className="row" key={String(t)}><div className="grow"><div className="title" style={{ fontWeight: 400 }}>{t}</div></div><span className={`badge ${on ? 'good' : ''}`}>{on ? 'On' : 'Off'}</span></div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </Page>
  );
}

export function Devices() {
  const { s, dispatch, toast, online, prefs, setPrefs } = useApp();
  const [revoke, setRevoke] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [restore, setRestore] = useState(false);
  function exportBackup() {
    const blob = new Blob([JSON.stringify({ app: 'doit', version: 1, exportedAt: new Date().toISOString(), data: s }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `doit-backup-${s.today}.json`; a.click();
    toast('Backup file created');
  }
  const c = s.conflicts[0];
  return (
    <Page title="Devices & sync" back sub="doit keeps your data on each device and syncs privately between them.">
      <div className="cols">
        <div>
          <div className="card" style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div className="ico tint" style={{ ['--c' as string]: online ? '#2e6a4f' : '#9a6224' }}><Icon name={online ? 'sync' : 'offline'} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 500 }}>{!online ? 'Offline — saving on this device' : s.outbox ? `Syncing ${s.outbox} change${s.outbox > 1 ? 's' : ''}…` : 'Everything is synced'}</div>
              <div className="small muted">{s.outbox} waiting in the outbox · marked synced only after the server confirms</div>
            </div>
            <button className="btn sm" onClick={() => setPrefs({ offline: !prefs.offline })}>{prefs.offline ? 'Go online' : 'Go offline'}</button>
          </div>
          <p className="xs faint" style={{ margin: '6px 4px' }}><Proto>Prototype: sync is simulated; no server is contacted.</Proto></p>
          {c && (
            <div className="card" style={{ marginTop: 12, borderColor: 'var(--danger)' }}>
              <div style={{ display: 'flex', gap: 10 }}><Icon name="alert" className="danger" /><div style={{ flex: 1 }}><div style={{ fontWeight: 500 }}>Needs your decision</div><div className="small muted">{c.field} of “{c.label}” was changed on two devices. Financial details are never overwritten automatically.</div></div></div>
              <button className="btn primary block" style={{ marginTop: 12 }} onClick={() => setConflict(true)}>Review</button>
            </div>
          )}
          <Section title="Devices">
            <div className="card list">
              {s.devices.map((d) => (
                <div className="row" key={d.id} style={d.revoked ? { opacity: 0.5 } : undefined}>
                  <div className="ico sm"><Icon name={d.kind === 'iphone' ? 'phone' : 'devices'} size={16} /></div>
                  <div className="grow"><div className="title">{d.name} {d.current && <span className="badge good">this device</span>}</div><div className="meta">{d.revoked ? 'Access revoked' : `Last seen ${fmtDay(d.lastSeen)} ${fmtTime(d.lastSeen)}`}</div></div>
                  {!d.current && !d.revoked && <button className="btn sm danger" onClick={() => setRevoke(d.id)}>Revoke</button>}
                </div>
              ))}
            </div>
          </Section>
        </div>
        <div>
          <Section title="Backup & restore">
            <div className="card">
              <div className="note warn" style={{ marginBottom: 12 }}><Icon name="alert" size={16} /><span>iPhone can delete a web app's stored data if it isn't opened for a while or storage runs low. Sync and regular backups protect you. Last backup: <b>28 Nov 2026</b>.</span></div>
              <div className="grid-2"><button className="btn" onClick={exportBackup}><Icon name="download" size={16} /> Export backup</button><button className="btn" onClick={() => setRestore(true)}><Icon name="upload" size={16} /> Restore</button></div>
              <div className="xs faint" style={{ marginTop: 8 }}>In the full app, backups are encrypted with your passphrase. This prototype exports plain JSON of the sample data.</div>
            </div>
          </Section>
          <Section title="Security">
            <div className="card">
              <div className="kv"><span className="k">Data on this device</span><span className="v">IndexedDB, app lock with Face ID / passkey</span></div>
              <div className="kv"><span className="k">Data sent to sync</span><span className="v">Encrypted on device (AES-GCM) before upload</span></div>
              <div className="kv"><span className="k">Gmail access</span><span className="v">{s.gmailConnected ? 'Read-only, connected' : 'Not connected'}</span></div>
              <div className="xs faint" style={{ marginTop: 6 }}>Planned design, not active in this prototype. See docs/ARCHITECTURE.md §2.7.</div>
            </div>
          </Section>
          <Section title="Activity log">
            <div className="card list">
              {s.audit.slice(0, 8).map((a) => <div className="row" key={a.id} style={{ minHeight: 40 }}><div className="grow"><div className="title" style={{ fontWeight: 400, whiteSpace: 'normal', fontSize: 13.5 }}>{a.text}</div><div className="meta">{fmtDay(a.at)} {fmtTime(a.at)}</div></div></div>)}
              {s.audit.length === 0 && <div className="empty small">No changes yet.</div>}
            </div>
          </Section>
        </div>
      </div>
      <Confirm open={!!revoke} onClose={() => setRevoke(null)} danger title="Revoke this device?" confirm="Revoke access"
        body={<>{s.devices.find((d) => d.id === revoke)?.name} will be signed out and can no longer sync. Data already on it stays there until the app is deleted from it.</>}
        onConfirm={() => { dispatch({ type: 'revokeDevice', id: revoke! }); toast('Device revoked'); }} />
      {c && (
        <Sheet open={conflict} onClose={() => setConflict(false)} title="Choose the correct amount">
          <p className="small muted" style={{ marginTop: -6 }}>{c.label}</p>
          <div className="grid-2">
            {[{ k: 'local' as const, v: c.local, d: c.localDevice }, { k: 'remote' as const, v: c.remote, d: c.remoteDevice }].map((o) => (
              <button key={o.k} className="card link" style={{ textAlign: 'left' }} onClick={() => { dispatch({ type: 'resolveConflict', id: c.id, keep: o.k }); toast(`Kept ${o.v}`); setConflict(false); }}>
                <div className="xs muted">{o.d}</div><div style={{ fontSize: 22, fontWeight: 600, margin: '4px 0' }}>{o.v}</div><div className="xs faint">Edited {fmtDay(c.at)}</div>
              </button>
            ))}
          </div>
          <p className="xs faint" style={{ marginTop: 12 }}>The version you don't keep is saved in the activity log.</p>
        </Sheet>
      )}
      <Sheet open={restore} onClose={() => setRestore(false)} title="Restore from backup">
        <div className="note warn" style={{ marginBottom: 12 }}><Icon name="alert" size={16} />Restoring replaces the data on this device with the backup. Your other devices will get the restored data on their next sync.</div>
        <label className="btn block"><Icon name="upload" size={16} /> Choose backup file<input type="file" accept="application/json" className="sr" onChange={(e) => {
          const f = e.target.files?.[0]; if (!f) return;
          f.text().then((t) => { try { const j = JSON.parse(t); if (j.app !== 'doit' || !j.data?.accounts) throw new Error(); dispatch({ type: 'reset', state: j.data }); toast('Backup restored'); setRestore(false); } catch { toast("That file isn't a doit backup"); } });
        }} /></label>
        <div className="small muted" style={{ marginTop: 10 }}>Current data: {s.transactions.length} transactions, <Money v={E.personalBalances(s)} compact /> across accounts.</div>
      </Sheet>
    </Page>
  );
}
