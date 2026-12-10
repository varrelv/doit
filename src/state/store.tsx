import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { DataState } from '../domain/types';
import { buildMockState } from '../data/mock';
import { reduce, type Action } from './reducer';

const KEY = 'doit-proto-v3';
const PREFS = 'doit-proto-prefs';

export interface Prefs {
  theme: 'system' | 'light' | 'dark';
  offline: boolean; // simulated
  loading: boolean; // simulated
  errors: boolean; // simulated failures for integrations
  empty: boolean; // new-user dataset
  weekendMode: boolean;
  hideAmounts: boolean;
  reduceGlass: boolean;
}
const defaultPrefs: Prefs = { theme: 'system', offline: false, loading: false, errors: false, empty: false, weekendMode: true, hideAmounts: false, reduceGlass: false };

export function emptyState(): DataState {
  const s = buildMockState();
  return {
    ...s, accounts: [], transactions: [], plans: [], flexMoves: [], goals: [], wishlist: [], incomeSources: [], incomeRecords: [], clients: [], invoices: [],
    cards: [], installments: [], subscriptions: [], bills: [], loans: [], loanRepayments: [], claims: [], reimbursementPayments: [], trips: [],
    inbox: [], conflicts: [], audit: [], devices: s.devices.filter((d) => d.current),
    statement: { ...s.statement, lines: [], state: 'none' },
  };
}

function load(): DataState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* corrupted: fall back */ }
  return buildMockState();
}

interface Toast { id: number; text: string; undo?: () => void }
interface Ctx {
  s: DataState;
  dispatch: (a: Action) => void;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  online: boolean;
  toast: (text: string, undo?: () => void) => void;
  toasts: Toast[];
  dismissToast: (id: number) => void;
  capture: { open: boolean; mode?: string; preset?: Record<string, string> };
  openCapture: (mode?: string, preset?: Record<string, string>) => void;
  closeCapture: () => void;
  resetData: () => void;
}
const C = createContext<Ctx>(null as never);
export const useApp = () => useContext(C);

export function Provider({ children }: { children: ReactNode }) {
  const [s, rawDispatch] = useReducer(reduce, undefined, load);
  const [prefs, setP] = useState<Prefs>(() => ({ ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }));
  const [netOnline, setNetOnline] = useState(navigator.onLine);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [capture, setCapture] = useState<Ctx['capture']>({ open: false });
  const saved = useRef<DataState | null>(null);
  const online = netOnline && !prefs.offline;

  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(s)); }, [s]);
  useEffect(() => { localStorage.setItem(PREFS, JSON.stringify(prefs)); }, [prefs]);
  useEffect(() => {
    const on = () => setNetOnline(true), off = () => setNetOnline(false);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);
  // Theme
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0f1210' : '#f6f3ec');
    };
    apply(); mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [prefs.theme]);
  useEffect(() => { document.documentElement.dataset.glass = prefs.reduceGlass ? 'off' : 'on'; }, [prefs.reduceGlass]);
  // Simulated sync: when online, the outbox drains after a short delay (server ack). Offline, it waits.
  useEffect(() => {
    if (!online || s.outbox === 0) return;
    const t = setTimeout(() => rawDispatch({ type: 'syncNow' }), 1600);
    return () => clearTimeout(t);
  }, [online, s.outbox]);

  const toast = useCallback((text: string, undo?: () => void) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, undo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setP((cur) => {
      const next = { ...cur, ...p };
      if (p.empty !== undefined && p.empty !== cur.empty) {
        if (p.empty) { saved.current = s; rawDispatch({ type: 'reset', state: emptyState() }); }
        else rawDispatch({ type: 'reset', state: saved.current ?? buildMockState() });
      }
      return next;
    });
  }, [s]);

  const value = useMemo<Ctx>(() => ({
    s, dispatch: rawDispatch, prefs, setPrefs, online, toast, toasts,
    dismissToast: (id) => setToasts((t) => t.filter((x) => x.id !== id)),
    capture, openCapture: (mode, preset) => setCapture({ open: true, mode, preset }), closeCapture: () => setCapture({ open: false }),
    resetData: () => { rawDispatch({ type: 'reset', state: buildMockState() }); setP((p) => ({ ...p, empty: false })); },
  }), [s, prefs, setPrefs, online, toast, toasts, capture]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const opId = () => (crypto.randomUUID ? crypto.randomUUID() : `op-${Date.now()}-${Math.random()}`);
