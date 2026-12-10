// Realistic mock data for the prototype. "Today" is fixed: Thu 10 Dec 2026, Asia/Jakarta. Payday: the 25th.
// Account opening balances are back-solved so that the engine-computed current balance equals a chosen target:
// every number in the UI therefore comes from the ledger, never from a hard-coded total.
import type {
  Account, Category, DataState, Transaction, Classification, TxKind, TxStatus, Evidence, StatementLine,
} from '../domain/types';
import { accountDelta } from '../domain/engine';
import { toIDR } from '../domain/money';

const TODAY = '2026-12-10';

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = rng(20261210);
const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
const between = (lo: number, hi: number, step = 1000) => Math.round((lo + r() * (hi - lo)) / step) * step;

export const categories: Category[] = [
  { id: 'housing', name: 'Housing', group: 'essential', icon: 'home', color: '#7a8b6f' },
  { id: 'groceries', name: 'Groceries', group: 'essential', icon: 'basket', color: '#5f8a6a' },
  { id: 'transport', name: 'Transport', group: 'essential', icon: 'car', color: '#6b7f99' },
  { id: 'utilities', name: 'Utilities', group: 'essential', icon: 'bolt', color: '#a08f5c' },
  { id: 'health', name: 'Health & fitness', group: 'essential', icon: 'heart', color: '#a06a6a' },
  { id: 'dining', name: 'Dining', group: 'lifestyle', icon: 'fork', color: '#b07a4f' },
  { id: 'coffee', name: 'Coffee', group: 'lifestyle', icon: 'cup', color: '#8a6a52' },
  { id: 'shopping', name: 'Shopping', group: 'lifestyle', icon: 'bag', color: '#8c6b8f' },
  { id: 'entertainment', name: 'Entertainment', group: 'lifestyle', icon: 'ticket', color: '#6f7fa6' },
  { id: 'subscriptions', name: 'Subscriptions', group: 'lifestyle', icon: 'repeat', color: '#5d8a8a' },
  { id: 'travel', name: 'Travel', group: 'lifestyle', icon: 'plane', color: '#4f7f8f' },
  { id: 'gifts', name: 'Gifts & family', group: 'lifestyle', icon: 'gift', color: '#a0705f' },
  { id: 'work', name: 'Work expenses', group: 'work', icon: 'briefcase', color: '#6a6a6a' },
  { id: 'salary', name: 'Salary', group: 'income', icon: 'wallet', color: '#2f5d46' },
  { id: 'freelance', name: 'Freelance & consulting', group: 'income', icon: 'spark', color: '#3f6f5a' },
  { id: 'biz-sales', name: 'Sales', group: 'business', icon: 'store', color: '#2f5d46' },
  { id: 'biz-stock', name: 'Green beans & supplies', group: 'business', icon: 'box', color: '#8a7a5c' },
  { id: 'biz-ship', name: 'Shipping', group: 'business', icon: 'truck', color: '#6b7f99' },
  { id: 'biz-ads', name: 'Marketing', group: 'business', icon: 'megaphone', color: '#8c6b8f' },
  { id: 'fees', name: 'Bank fees', group: 'financial', icon: 'receipt', color: '#888' },
];

const accountsBase: (Account & { target?: number })[] = [
  { id: 'bca', name: 'BCA Tahapan', institution: 'BCA', type: 'bank', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#1f4e9a', active: true, mask: '•• 4821', target: 25_348_500 },
  { id: 'jago', name: 'Jago Main', institution: 'Bank Jago', type: 'bank', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#d9a43b', active: true, mask: '•• 7710', target: 4_215_000 },
  { id: 'gopay', name: 'GoPay', institution: 'Gojek', type: 'ewallet', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#00a5cf', active: true, target: 612_000 },
  { id: 'cash', name: 'Cash', institution: 'Wallet', type: 'cash', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#6f7a63', active: true, target: 850_000 },
  { id: 'savings', name: 'Jago Tabungan', institution: 'Bank Jago', type: 'savings', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#3f6f5a', active: true, mask: '•• 7722', target: 52_000_000, notes: 'Emergency fund, Japan trip and house deposit live here.' },
  { id: 'deposito', name: 'BCA Deposito 6 bln', institution: 'BCA', type: 'savings', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#1f4e9a', active: true, restricted: true, target: 25_000_000, notes: 'Matures 3 Mar 2027.' },
  { id: 'bca-cc', name: 'BCA Visa Platinum', institution: 'BCA', type: 'credit_card', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#26365c', active: true, mask: '•• 0932', target: -24_215_000 },
  { id: 'cimb-cc', name: 'CIMB Niaga World', institution: 'CIMB Niaga', type: 'credit_card', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#7a2b2b', active: true, mask: '•• 5510', target: -5_964_000 },
  { id: 'kredivo', name: 'Kredivo PayLater', institution: 'Kredivo', type: 'liability', scope: 'personal', currency: 'IDR', openingBalance: 0, color: '#2f5aa8', active: true },
  { id: 'biz', name: 'Rumah Sangrai — Jago', institution: 'Bank Jago', type: 'bank', scope: 'business', currency: 'IDR', openingBalance: 0, color: '#8a6a52', active: true, mask: '•• 9034', target: 6_480_000, notes: 'Side business: small-batch roasted coffee.' },
  { id: 'bibit', name: 'Bibit Reksa Dana', institution: 'Bibit', type: 'investment', scope: 'personal', currency: 'IDR', openingBalance: 41_270_000, color: '#2f7a5a', active: true, estimated: true, notes: 'Market value as of 9 Dec 2026, entered manually.' },
  { id: 'motor', name: 'Honda Vario 160', institution: 'Vehicle', type: 'asset', scope: 'personal', currency: 'IDR', openingBalance: 24_000_000, color: '#777', active: true, estimated: true, notes: 'Estimated resale value.' },
];

const txs: Transaction[] = [];
let n = 0;
function ev(source: Evidence['source'], label: string, at: string, reference?: string): Evidence {
  return { id: `ev-${++n}`, source, label, capturedAt: at, reference };
}
interface TxIn {
  id?: string; date: string; kind: TxKind; amount: number; account: string; to?: string; merchant?: string; desc: string; cat?: string;
  status?: TxStatus; cls?: Classification; method?: string; evidence?: Evidence[]; links?: Transaction['links']; principal?: number; interest?: number;
  currency?: Transaction['currency']; rate?: string; rateDate?: string; notes?: string;
}
function add(t: TxIn): Transaction {
  const id = t.id ?? `t-${String(++n).padStart(4, '0')}`;
  const currency = t.currency ?? 'IDR';
  const tx: Transaction = {
    id, date: t.date, kind: t.kind, amount: t.amount, currency, accountId: t.account, toAccountId: t.to, merchant: t.merchant,
    description: t.desc, categoryId: t.cat, status: t.status ?? 'completed', classification: t.cls ?? 'personal',
    paymentMethod: t.method, evidence: t.evidence ?? [ev('manual', 'Entered manually', t.date)], links: t.links,
    principal: t.principal, interest: t.interest, notes: t.notes,
    idrAmount: currency === 'IDR' ? undefined : toIDR(t.amount, currency, t.rate!), fxRate: t.rate, fxRateDate: t.rateDate,
    createdAt: t.date, updatedAt: t.date, version: 1,
  };
  txs.push(tx);
  return tx;
}
const d = (m: string, dd: number, time = '12:00') => `${m}-${String(dd).padStart(2, '0')}T${time}`;

// ---------- Jul–Nov history ----------
const MONTHS = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];
const coffeeSpots = ['Kopi Kenangan', 'Fore Coffee', 'Tuku', 'Starbucks', 'Kopi Nako'];
const diningSpots = ['Sate Khas Senayan', 'Bakmi GM', 'Sushi Tei', 'HokBen', 'GrabFood', 'Warung Pasta', 'Solaria'];
const shops = ['Tokopedia', 'Shopee', 'Uniqlo', 'Zalora', 'IKEA Alam Sutera'];
const groceries = ['Superindo', 'Ranch Market', 'Hero Supermarket', 'Alfamart'];

MONTHS.forEach((m, mi) => {
  add({ date: d(m, 1, '09:10'), kind: 'expense', amount: 4_500_000, account: 'bca', merchant: 'Kos Setiabudi', desc: 'Monthly rent', cat: 'housing', method: 'BCA transfer' });
  add({ date: d(m, 3, '08:00'), kind: 'expense', amount: between(590_000, 720_000), account: 'bca', merchant: 'PLN', desc: 'Electricity', cat: 'utilities' });
  add({ date: d(m, 5, '08:00'), kind: 'expense', amount: 385_000, account: 'bca', merchant: 'IndiHome', desc: 'Internet', cat: 'utilities' });
  add({ date: d(m, 15, '07:00'), kind: 'expense', amount: 449_000, account: 'jago', merchant: 'Fit Hub', desc: 'Gym membership', cat: 'health' });
  add({ date: d(m, 14, '03:00'), kind: 'expense', amount: m >= '2026-11' ? 186_000 : 169_000, account: 'bca-cc', merchant: 'Netflix', desc: 'Netflix Premium', cat: 'subscriptions' });
  add({ date: d(m, 18, '03:00'), kind: 'expense', amount: 64_000, account: 'jago', merchant: 'Spotify', desc: 'Spotify Premium', cat: 'subscriptions' });
  add({ date: d(m, 22, '03:00'), kind: 'expense', amount: 159_000, account: 'cimb-cc', merchant: 'Apple', desc: 'iCloud+ 2 TB', cat: 'subscriptions' });
  add({ date: d(m, 22, '04:00'), kind: 'expense', amount: 200_000, account: 'cimb-cc', merchant: 'Telkomsel', desc: 'Halo postpaid', cat: 'utilities' });
  for (const dd of [6, 13, 20, 27]) add({ date: d(m, dd, '17:30'), kind: 'expense', amount: between(480_000, 880_000), account: pick(['jago', 'bca-cc']), merchant: pick(groceries), desc: 'Groceries', cat: 'groceries' });
  for (let i = 0; i < 11; i++) add({ date: d(m, 2 + Math.floor(r() * 27), '08:20'), kind: 'expense', amount: between(18_000, 85_000, 500), account: 'gopay', merchant: pick(['Gojek', 'Grab']), desc: 'Ride', cat: 'transport', method: 'GoPay' });
  for (let i = 0; i < 9; i++) add({ date: d(m, 1 + Math.floor(r() * 28), '10:15'), kind: 'expense', amount: between(26_000, 58_000, 500), account: pick(['gopay', 'gopay', 'cash']), merchant: pick(coffeeSpots), desc: 'Coffee', cat: 'coffee' });
  for (let i = 0; i < 6; i++) add({ date: d(m, 1 + Math.floor(r() * 28), '19:40'), kind: 'expense', amount: between(85_000, 420_000), account: pick(['bca-cc', 'jago', 'gopay']), merchant: pick(diningSpots), desc: 'Dinner', cat: 'dining' });
  for (let i = 0; i < 2 + (mi % 2); i++) add({ date: d(m, 3 + Math.floor(r() * 25), '21:05'), kind: 'expense', amount: between(150_000, 1_100_000), account: 'bca-cc', merchant: pick(shops.slice(0, 4)), desc: 'Online order', cat: 'shopping' });
  add({ date: d(m, 11, '19:00'), kind: 'expense', amount: between(100_000, 260_000), account: 'bca-cc', merchant: pick(['CGV', 'XXI', 'Timezone']), desc: 'Movies', cat: 'entertainment' });
  for (const dd of [4, 18]) add({ date: d(m, dd, '07:50'), kind: 'transfer', amount: 500_000, account: 'bca', to: 'gopay', desc: 'Top up GoPay' });
  add({ date: d(m, 9, '12:00'), kind: 'transfer', amount: 300_000, account: 'bca', to: 'cash', desc: 'ATM withdrawal' });
  add({ date: d(m, 15, '10:00'), kind: 'cc_payment', amount: 6_800_000 + mi * 150_000, account: 'bca', to: 'bca-cc', desc: 'Pay BCA Visa statement' });
  add({ date: d(m, 21, '10:00'), kind: 'cc_payment', amount: 1_200_000, account: 'jago', to: 'cimb-cc', desc: 'Pay CIMB Niaga statement' });
  add({ date: d(m, 25, '06:00'), kind: 'income', amount: 24_500_000, account: 'bca', merchant: 'PT Nusantara Digital', desc: 'Salary', cat: 'salary', links: { incomeSourceId: 'src-salary' }, evidence: [ev('statement', 'BCA e-statement', d(m, 25))] });
  add({ date: d(m, 25, '08:00'), kind: 'transfer', amount: 3_500_000, account: 'bca', to: 'jago', desc: 'Move to Jago for daily spending' });
  add({ date: d(m, 26, '09:00'), kind: 'transfer', amount: 4_000_000, account: 'bca', to: 'savings', desc: 'Savings: emergency fund + Japan' });
  add({ date: d(m, 20, '09:00'), kind: 'loan_repayment_paid', amount: 1_000_000, account: 'bca', merchant: 'Om Hendra', desc: 'Repay Om Hendra (motorbike)', principal: 1_000_000, interest: 0, links: { loanId: 'loan-hendra' } });
  // side business
  for (let i = 0; i < 5; i++) add({ date: d(m, 2 + i * 5, '14:00'), kind: 'business_revenue', amount: between(520_000, 1_450_000), account: 'biz', merchant: 'Tokopedia Seller', desc: 'Marketplace payout', cat: 'biz-sales' });
  add({ date: d(m, 7, '10:00'), kind: 'business_expense', amount: between(1_800_000, 2_400_000), account: 'biz', merchant: 'Java Frinsa Estate', desc: 'Green beans 10 kg', cat: 'biz-stock' });
  add({ date: d(m, 12, '10:00'), kind: 'business_expense', amount: between(250_000, 420_000), account: 'biz', merchant: 'Packindo', desc: 'Valve bags & labels', cat: 'biz-stock' });
  add({ date: d(m, 24, '10:00'), kind: 'business_expense', amount: between(220_000, 380_000), account: 'biz', merchant: 'JNE', desc: 'Shipping', cat: 'biz-ship' });
  add({ date: d(m, 16, '10:00'), kind: 'business_expense', amount: 500_000, account: 'biz', merchant: 'Meta Ads', desc: 'Instagram ads', cat: 'biz-ads' });
  add({ date: d(m, 28, '18:00'), kind: 'owner_withdrawal', amount: 2_000_000, account: 'biz', to: 'bca', desc: 'Owner withdrawal to personal' });
});

// Freelance consulting (irregular)
add({ date: d('2026-08', 12, '11:00'), kind: 'income', amount: 6_000_000, account: 'bca', merchant: 'Studio Kala', desc: 'UX audit — phase 1', cat: 'freelance', links: { incomeSourceId: 'src-kala' } });
add({ date: d('2026-10', 9, '11:00'), kind: 'income', amount: 7_500_000, account: 'bca', merchant: 'Studio Kala', desc: 'UX audit — phase 2', cat: 'freelance', links: { incomeSourceId: 'src-kala' } });
add({ date: d('2026-11', 14, '11:00'), kind: 'income', amount: 3_000_000, account: 'jago', merchant: 'Kelas Produk', desc: 'Workshop fee (1 of 2)', cat: 'freelance', links: { incomeSourceId: 'src-workshop' } });

// iPhone on 12-month 0% card instalment (one purchase; monthly bills are card debt, not new spending)
add({ id: 't-iphone', date: d('2026-08', 8, '15:20'), kind: 'expense', amount: 20_988_000, account: 'bca-cc', merchant: 'iBox Grand Indonesia', desc: 'iPhone 17 Pro — 0% 12x', cat: 'shopping', links: { installmentId: 'inst-iphone' } });
// IKEA via Kredivo PayLater, 6 months
add({ id: 't-ikea', date: d('2026-10', 4, '16:00'), kind: 'expense', amount: 3_600_000, account: 'kredivo', merchant: 'IKEA Alam Sutera', desc: 'Desk & shelving', cat: 'shopping', links: { installmentId: 'inst-ikea' } });
add({ date: d('2026-11', 4, '09:00'), kind: 'cc_payment', amount: 600_000, account: 'jago', to: 'kredivo', desc: 'Kredivo instalment 1/6', links: { installmentId: 'inst-ikea' } });
add({ date: d('2026-12', 4, '09:00'), kind: 'cc_payment', amount: 600_000, account: 'jago', to: 'kredivo', desc: 'Kredivo instalment 2/6', links: { installmentId: 'inst-ikea' } });

// Singapore weekend (Oct) — foreign currency on card
const sg = (dd: number, amt: number, merchant: string, cat: string, desc: string) =>
  add({ date: d('2026-10', dd, '13:00'), kind: 'expense', amount: amt, currency: 'SGD', rate: '12480.50', rateDate: `2026-10-${dd}`, account: 'cimb-cc', merchant, desc, cat, links: { tripId: 'trip-sg' } });
sg(16, 4_850, 'Lau Pa Sat', 'dining', 'Satay street dinner');
sg(17, 12_800, 'Gardens by the Bay', 'travel', 'Cloud Forest tickets');
sg(17, 3_420, 'Grab SG', 'transport', 'Rides');
sg(17, 9_600, 'Din Tai Fung', 'dining', 'Lunch');
sg(18, 18_990, 'Kinokuniya', 'shopping', 'Books');
add({ date: d('2026-10', 14, '20:00'), kind: 'expense', amount: 1_480_000, account: 'cimb-cc', merchant: 'Scoot', desc: 'Flights CGK–SIN', cat: 'travel', links: { tripId: 'trip-sg' } });
add({ date: d('2026-10', 14, '20:05'), kind: 'expense', amount: 2_150_000, account: 'cimb-cc', merchant: 'Agoda', desc: 'Hotel 2 nights', cat: 'travel', links: { tripId: 'trip-sg' } });

// Loans: money I lent
add({ id: 't-lend-dimas', date: d('2026-08', 15, '19:00'), kind: 'loan_out', amount: 5_000_000, account: 'bca', merchant: 'Dimas Aditya', desc: 'Lent to Dimas (laptop repair)', links: { loanId: 'loan-dimas' } });
add({ id: 't-rep-d1', date: d('2026-09', 30, '20:00'), kind: 'loan_repayment_received', amount: 1_000_000, account: 'bca', merchant: 'Dimas Aditya', desc: 'Dimas repayment', principal: 1_000_000, interest: 0, links: { loanId: 'loan-dimas' } });
add({ id: 't-rep-d2', date: d('2026-10', 31, '20:00'), kind: 'loan_repayment_received', amount: 1_000_000, account: 'bca', merchant: 'Dimas Aditya', desc: 'Dimas repayment', principal: 1_000_000, interest: 0, links: { loanId: 'loan-dimas' } });
add({ id: 't-rep-d3', date: d('2026-11', 30, '21:00'), kind: 'loan_repayment_received', amount: 500_000, account: 'gopay', merchant: 'Dimas Aditya', desc: 'Dimas partial repayment', principal: 500_000, interest: 0, links: { loanId: 'loan-dimas' } });
add({ id: 't-lend-sarah', date: d('2026-09', 1, '12:00'), kind: 'loan_out', amount: 1_500_000, account: 'jago', merchant: 'Sarah Wijaya', desc: 'Lent to Sarah (concert tickets)', links: { loanId: 'loan-sarah' } });
add({ id: 't-lend-bima', date: d('2026-07', 10, '12:00'), kind: 'loan_out', amount: 2_000_000, account: 'bca', merchant: 'Bima Santoso', desc: 'Lent to Bima', links: { loanId: 'loan-bima' } });
add({ id: 't-rep-b1', date: d('2026-09', 10, '12:00'), kind: 'loan_repayment_received', amount: 2_100_000, account: 'bca', merchant: 'Bima Santoso', desc: 'Bima repaid in full', principal: 2_000_000, interest: 100_000, links: { loanId: 'loan-bima' } });

// Reimbursements
add({ id: 't-taxi', date: d('2026-09', 8, '18:00'), kind: 'expense', amount: 640_000, account: 'gopay', merchant: 'Bluebird', desc: 'Client visit taxis', cat: 'work', cls: 'work_reimbursable', links: { claimId: 'cl-taxi' } });
add({ id: 't-rp-taxi', date: d('2026-09', 30, '10:00'), kind: 'reimbursement_payment', amount: 640_000, account: 'bca', merchant: 'PT Nusantara Digital', desc: 'Reimbursement — taxis Sept', links: { claimId: 'cl-taxi' } });
add({ id: 't-hotel', date: d('2026-10', 20, '22:00'), kind: 'expense', amount: 1_000_000, account: 'bca-cc', merchant: 'Hotel Tentrem Semarang', desc: 'Hotel — Semarang client workshop', cat: 'work', cls: 'work_reimbursable', links: { claimId: 'cl-hotel' } });
add({ id: 't-rp-h1', date: d('2026-11', 5, '10:00'), kind: 'reimbursement_payment', amount: 500_000, account: 'bca', merchant: 'PT Nusantara Digital', desc: 'Reimbursement — hotel (part 1)', links: { claimId: 'cl-hotel' } });
add({ id: 't-rp-h2', date: d('2026-11', 28, '10:00'), kind: 'reimbursement_payment', amount: 300_000, account: 'bca', merchant: 'PT Nusantara Digital', desc: 'Reimbursement — hotel (part 2)', links: { claimId: 'cl-hotel' } });
add({ id: 't-flight', date: d('2026-11', 12, '09:30'), kind: 'expense', amount: 2_400_000, account: 'bca-cc', merchant: 'Garuda Indonesia', desc: 'Flight CGK–DPS, Bali offsite', cat: 'work', cls: 'work_reimbursable', links: { claimId: 'cl-flight' }, evidence: [ev('manual', 'Entered manually', '2026-11-12'), ev('gmail', 'E-ticket email from Garuda Indonesia', '2026-11-12', 'GA-8XK2QP')] });
add({ id: 't-snack', date: d('2026-11', 19, '16:00'), kind: 'expense', amount: 150_000, account: 'gopay', merchant: 'Indomaret', desc: 'Snacks for team meeting', cat: 'work', cls: 'work_reimbursable', links: { claimId: 'cl-snack' } });
add({ date: d('2026-11', 21, '13:00'), kind: 'expense', amount: 350_000, account: 'jago', merchant: 'Gramedia', desc: 'Design book (work, not claimable)', cat: 'work', cls: 'work_non_reimbursable' });

// ---------- December (1–10) ----------
const D = '2026-12';
add({ date: d(D, 1, '09:10'), kind: 'expense', amount: 4_500_000, account: 'bca', merchant: 'Kos Setiabudi', desc: 'Monthly rent', cat: 'housing' });
add({ date: d(D, 3, '08:00'), kind: 'expense', amount: 702_000, account: 'bca', merchant: 'PLN', desc: 'Electricity', cat: 'utilities' });
add({ date: d(D, 5, '08:00'), kind: 'expense', amount: 385_000, account: 'bca', merchant: 'IndiHome', desc: 'Internet', cat: 'utilities' });
add({ date: d(D, 4, '07:50'), kind: 'transfer', amount: 500_000, account: 'bca', to: 'gopay', desc: 'Top up GoPay' });
add({ date: d(D, 6, '17:30'), kind: 'expense', amount: 812_000, account: 'jago', merchant: 'Ranch Market', desc: 'Groceries', cat: 'groceries' });
for (const [dd, amt, m] of [[1, 34_000, 'Gojek'], [2, 52_500, 'Grab'], [3, 27_000, 'Gojek'], [7, 64_000, 'Grab'], [8, 31_000, 'Gojek'], [9, 45_500, 'Grab']] as [number, number, string][])
  add({ date: d(D, dd, '08:20'), kind: 'expense', amount: amt, account: 'gopay', merchant: m, desc: 'Ride', cat: 'transport', method: 'GoPay' });
for (const [dd, amt, m] of [[1, 38_000, 'Kopi Kenangan'], [2, 52_000, 'Starbucks'], [4, 33_000, 'Tuku'], [5, 48_000, 'Fore Coffee'], [7, 44_000, 'Kopi Nako'], [8, 56_000, 'Starbucks'], [9, 38_000, 'Kopi Kenangan'], [10, 41_000, 'Fore Coffee']] as [number, number, string][])
  add({ date: d(D, dd, '09:45'), kind: 'expense', amount: amt, account: 'gopay', merchant: m, desc: 'Coffee', cat: 'coffee' });
add({ date: d(D, 2, '20:10'), kind: 'expense', amount: 386_000, account: 'bca-cc', merchant: 'Sushi Tei', desc: 'Dinner with Anya', cat: 'dining' });
add({ date: d(D, 4, '20:30'), kind: 'expense', amount: 1_240_000, account: 'bca-cc', merchant: 'Plataran Menteng', desc: 'Friends dinner', cat: 'dining' });
add({ date: d(D, 6, '19:30'), kind: 'expense', amount: 512_000, account: 'jago', merchant: 'Sate Khas Senayan', desc: 'Family dinner', cat: 'dining' });
add({ date: d(D, 8, '12:30'), kind: 'expense', amount: 268_000, account: 'gopay', merchant: 'GrabFood', desc: 'Lunch order', cat: 'dining', evidence: [ev('gmail', 'GrabFood receipt', '2026-12-08', 'A-7KQ2M9')] });
add({ date: d(D, 9, '19:50'), kind: 'expense', amount: 945_000, account: 'bca-cc', merchant: 'Kaum Jakarta', desc: 'Birthday dinner (Rara)', cat: 'dining' });
const shopeeOrder = add({ id: 't-shopee-dec', date: d(D, 3, '22:00'), kind: 'expense', amount: 249_000, account: 'bca-cc', merchant: 'Shopee', desc: 'Phone case & cable', cat: 'shopping', evidence: [ev('gmail', 'Shopee order confirmation', '2026-12-03', '2612039QXH')] });
add({ date: d(D, 7, '11:00'), kind: 'refund', amount: 249_000, account: 'bca-cc', merchant: 'Shopee', desc: 'Refund — item not as described', cat: 'shopping', links: { refundOf: shopeeOrder.id }, evidence: [ev('gmail', 'Shopee refund email', '2026-12-07', 'RF-2612070031')] });
add({ date: d(D, 5, '21:00'), kind: 'expense', amount: 1_390_000, account: 'bca-cc', merchant: 'Uniqlo', desc: 'Winter jacket for Tokyo', cat: 'shopping' });
add({ date: d(D, 8, '23:10'), kind: 'expense', amount: 412_000, account: 'bca-cc', merchant: 'Tokopedia', desc: 'Payment failed — card declined', cat: 'shopping', status: 'failed', evidence: [ev('gmail', 'Tokopedia "Pembayaran gagal"', '2026-12-08')] });
add({ date: d(D, 10, '08:05'), kind: 'expense', amount: 47_000, account: 'gopay', merchant: 'Grab', desc: 'Ride to office', cat: 'transport', status: 'pending', method: 'GoPay' });
add({ date: d(D, 6, '15:00'), kind: 'expense', amount: 180_000, account: 'cash', merchant: 'Pasar Santa', desc: 'Flowers & snacks', cat: 'gifts' });
add({ id: 't-client-dinner', date: d(D, 5, '20:00'), kind: 'expense', amount: 1_850_000, account: 'bca-cc', merchant: 'Henshin', desc: 'Client dinner — Bank Arta', cat: 'work', cls: 'work_reimbursable', links: { claimId: 'cl-dinner' } });
add({ date: d(D, 3, '10:00'), kind: 'transfer', amount: 2_500_000, account: 'bca', to: 'savings', desc: 'Japan trip savings' });
// business December
add({ date: d(D, 2, '14:00'), kind: 'business_revenue', amount: 1_180_000, account: 'biz', merchant: 'Tokopedia Seller', desc: 'Marketplace payout', cat: 'biz-sales' });
add({ date: d(D, 7, '14:00'), kind: 'business_revenue', amount: 860_000, account: 'biz', merchant: 'Tokopedia Seller', desc: 'Marketplace payout', cat: 'biz-sales' });
add({ date: d(D, 8, '10:00'), kind: 'business_revenue', amount: 1_500_000, account: 'biz', merchant: 'Kantor Ruang Kerja', desc: 'INV-RS-011 partial payment', cat: 'biz-sales', links: { invoiceId: 'inv-011' } });
add({ date: d(D, 7, '10:00'), kind: 'business_expense', amount: 2_250_000, account: 'biz', merchant: 'Java Frinsa Estate', desc: 'Green beans 10 kg (holiday batch)', cat: 'biz-stock' });
add({ date: d(D, 9, '10:00'), kind: 'business_expense', amount: 186_000, account: 'biz', merchant: 'JNE', desc: 'Shipping', cat: 'biz-ship' });

// ---------- back-solve opening balances ----------
const accounts: Account[] = accountsBase.map(({ target, ...a }) => {
  if (target === undefined) return a;
  const delta = txs.reduce((s, t) => s + accountDelta(t, a.id), 0);
  return { ...a, openingBalance: target - delta };
});

// ---------- BCA November statement (for Import / Reconcile) ----------
function buildStatement(): DataState['statement'] {
  const nov = txs.filter((t) => t.date.startsWith('2026-11') && t.status === 'completed' && (t.accountId === 'bca' || t.toAccountId === 'bca'))
    .sort((a, b) => a.date.localeCompare(b.date));
  const opening = accounts.find((a) => a.id === 'bca')!.openingBalance + txs.filter((t) => t.date < '2026-11-01').reduce((s, t) => s + accountDelta(t, 'bca'), 0);
  let bal = opening;
  const lines: StatementLine[] = [];
  const missingId = nov.find((t) => t.kind === 'loan_repayment_paid')?.id;
  nov.forEach((t, i) => {
    const delta = accountDelta(t, 'bca');
    if (t.id === missingId) return; // appears in doit but not on the statement (e.g. paid from another account by mistake)
    bal += delta;
    const desc = t.kind === 'income' ? `TRSF E-BANKING CR ${t.merchant?.toUpperCase()}` : t.kind === 'transfer' || t.kind === 'cc_payment' ? `TRSF E-BANKING DB ${t.description.toUpperCase()}` : t.kind === 'reimbursement_payment' ? 'TRSF E-BANKING CR PT NUSANTARA DIGITAL REIMB' : `DEBIT DOMESTIK ${t.merchant?.toUpperCase() ?? ''}`;
    lines.push({ id: `sl-${i}`, date: t.date.slice(0, 10), description: desc, debit: delta < 0 ? -delta : 0, credit: delta > 0 ? delta : 0, balance: bal, result: 'matched', matchTxId: t.id, confidence: i % 5 === 0 ? 'medium' : 'high', reference: `${String(1000 + i * 37)}` });
  });
  const dimas = txs.find((t) => t.id === 't-rep-d3')!;
  const extra: Omit<StatementLine, 'balance' | 'id'>[] = [
    { date: '2026-11-30', description: 'BIAYA ADM', debit: 15_000, credit: 0, result: 'new', suggestedKind: 'expense', confidence: 'high' },
    { date: '2026-11-30', description: 'BUNGA', debit: 0, credit: 18_412, result: 'new', suggestedKind: 'income', confidence: 'high' },
    { date: '2026-11-17', description: 'TRSF E-BANKING DB 1711/FTSCY/WS95051 RARA KADO', debit: 350_000, credit: 0, result: 'new', suggestedKind: 'expense', confidence: 'low' },
    // Same amount and day as a repayment the user logged on GoPay: likely the same money, recorded on the wrong account.
    { date: '2026-11-30', description: 'TRSF E-BANKING CR 3011/FTSCY/WS95051 DIMAS ADITYA', debit: 0, credit: 500_000, result: 'duplicate', matchTxId: dimas.id, suggestedKind: 'loan_repayment_received', confidence: 'medium' },
  ];
  const all = [...lines, ...extra.map((e, i) => ({ ...e, id: `sl-x${i}`, balance: 0 }))].sort((a, b) => a.date.localeCompare(b.date));
  let run = opening;
  for (const l of all) { run += l.credit - l.debit; l.balance = run; }
  const missing: StatementLine | undefined = missingId ? (() => { const t = txs.find((x) => x.id === missingId)!; return { id: 'sl-missing', date: t.date.slice(0, 10), description: `In doit, not on statement: ${t.description}`, debit: t.amount, credit: 0, balance: 0, result: 'missing', matchTxId: t.id }; })() : undefined;
  return { fileName: 'BCA_eStatement_Nov2026.pdf', period: '1–30 Nov 2026', account: 'bca', opening, closing: run, lines: missing ? [...all, missing] : all, state: 'none' };
}

export function buildMockState(): DataState {
  return {
    today: TODAY,
    payday: '2026-12-25',
    user: { name: 'Nadia Pramesti', email: 'nadia@example.com' },
    accounts,
    transactions: txs.map((t) => ({ ...t })),
    categories,
    plans: [
      { id: 'plan-dec', name: 'December', type: 'time', period: 'Payday to payday', start: '2026-11-25', end: '2026-12-24', emoji: '◐', allocations: [
        { categoryId: 'dining', amount: 3_000_000 }, { categoryId: 'coffee', amount: 900_000 }, { categoryId: 'shopping', amount: 2_500_000 },
        { categoryId: 'entertainment', amount: 600_000 }, { categoryId: 'gifts', amount: 1_000_000 } ] },
      { id: 'plan-ess', name: 'Essentials', type: 'time', period: 'Payday to payday', start: '2026-11-25', end: '2026-12-24', emoji: '▣', essential: true, allocations: [
        { categoryId: 'groceries', amount: 3_200_000 }, { categoryId: 'transport', amount: 900_000 } ] },
      { id: 'plan-weekend', name: 'This weekend', type: 'time', period: 'Fri 11 – Sun 13 Dec', start: '2026-12-11', end: '2026-12-13', emoji: '☼', allocations: [
        { categoryId: 'dining', amount: 600_000 }, { categoryId: 'entertainment', amount: 250_000 }, { categoryId: 'coffee', amount: 150_000 } ] },
      { id: 'plan-wedding', name: "Rara & Ilham's wedding", type: 'event', period: '19 Dec 2026', start: '2026-12-01', end: '2026-12-19', emoji: '◇', allocations: [
        { categoryId: 'gifts', amount: 1_500_000 }, { categoryId: 'shopping', amount: 800_000 } ] },
      { id: 'plan-coffee', name: 'Coffee habit', type: 'activity', period: 'December', start: '2026-12-01', end: '2026-12-31', emoji: '◒', allocations: [{ categoryId: 'coffee', amount: 700_000 }] },
      { id: 'plan-tokyo', name: 'Tokyo winter trip', type: 'goal', period: '14–21 Jan 2027', start: '2026-12-01', end: '2027-01-21', emoji: '△', allocations: [{ categoryId: 'travel', amount: 18_000_000 }, { categoryId: 'shopping', amount: 2_000_000 }] },
      { id: 'plan-desk', name: 'Home office upgrade', type: 'purchase', period: 'By Feb 2027', start: '2026-10-01', end: '2027-02-28', emoji: '□', strict: true, includeTxIds: ['t-ikea'], allocations: [{ categoryId: 'shopping', amount: 6_000_000 }] },
    ],
    flexMoves: [],
    goals: [
      { id: 'g-emergency', name: 'Emergency fund', kind: 'Emergency', target: 60_000_000, saved: 38_000_000, monthly: 2_000_000, targetDate: '2027-09-30', accountId: 'savings', emoji: '◎', contributedThisCycle: 1_500_000 },
      { id: 'g-japan', name: 'Japan, January', kind: 'Travel', target: 25_000_000, saved: 14_000_000, monthly: 2_500_000, targetDate: '2027-01-10', accountId: 'savings', emoji: '△', contributedThisCycle: 2_500_000 },
      { id: 'g-house', name: 'House deposit', kind: 'Down payment', target: 150_000_000, saved: 22_000_000, monthly: 1_500_000, targetDate: '2030-12-31', accountId: 'deposito', emoji: '⌂', contributedThisCycle: 0 },
      { id: 'g-course', name: 'UX research certificate', kind: 'Education', target: 8_500_000, saved: 2_000_000, monthly: 1_000_000, targetDate: '2027-06-30', emoji: '✎', contributedThisCycle: 0 },
    ],
    wishlist: [
      { id: 'w-sony', name: 'Sony WH-1000XM6', price: 6_499_000, saved: 2_100_000, category: 'Gadgets', priority: 'medium', desiredDate: '2027-02-14', status: 'saving', image: '🎧', monthly: 1_100_000, url: 'https://www.tokopedia.com/' },
      { id: 'w-kindle', name: 'Kindle Paperwhite', price: 2_799_000, saved: 2_799_000, category: 'Gadgets', priority: 'low', desiredDate: '2026-12-20', status: 'ready', image: '📖', monthly: 0 },
      { id: 'w-x100', name: 'Fujifilm X100VI', price: 31_500_000, saved: 0, category: 'Gadgets', priority: 'low', desiredDate: '2027-08-01', status: 'considering', image: '📷', monthly: 0 },
      { id: 'w-chair', name: 'Ergonomic chair', price: 5_200_000, saved: 1_000_000, category: 'Furniture', priority: 'high', desiredDate: '2027-01-31', status: 'saving', image: '🪑', monthly: 2_100_000 },
      { id: 'w-hoka', name: 'Running shoes', price: 2_450_000, saved: 2_450_000, category: 'Fashion', priority: 'medium', desiredDate: '2026-11-01', status: 'purchased', image: '👟', monthly: 0 },
    ],
    incomeSources: [
      { id: 'src-salary', name: 'Salary', type: 'employment', payer: 'PT Nusantara Digital', expected: 24_500_000, frequency: 'monthly', payDay: 25, accountId: 'bca', withholding: 2_140_000, active: true, notes: 'Net after PPh 21 and BPJS.' },
      { id: 'src-kala', name: 'UX consulting', type: 'consulting', payer: 'Studio Kala', expected: 7_500_000, frequency: 'irregular', accountId: 'bca', withholding: 0, active: true, notes: 'Per-phase invoices, net 14.' },
      { id: 'src-workshop', name: 'Workshops', type: 'freelance', payer: 'Kelas Produk', expected: 6_000_000, frequency: 'irregular', accountId: 'jago', active: true },
      { id: 'src-roastery', name: 'Rumah Sangrai', type: 'small_business', payer: 'Own business', expected: 2_000_000, frequency: 'monthly', accountId: 'bca', active: true, notes: 'Owner withdrawals only. Business revenue is tracked in Side business.' },
    ],
    incomeRecords: [
      { id: 'ir-nov', sourceId: 'src-salary', label: 'November salary', expected: 24_500_000, received: 24_500_000, dueDate: '2026-11-25', status: 'received', txIds: [] },
      { id: 'ir-dec', sourceId: 'src-salary', label: 'December salary', expected: 24_500_000, received: 0, dueDate: '2026-12-25', status: 'expected', txIds: [] },
      { id: 'ir-kala3', sourceId: 'src-kala', label: 'UX audit — phase 3', expected: 7_500_000, received: 0, dueDate: '2026-12-20', status: 'invoiced', txIds: [] },
      { id: 'ir-workshop', sourceId: 'src-workshop', label: 'Workshop fee', expected: 6_000_000, received: 3_000_000, dueDate: '2026-11-30', status: 'overdue', txIds: [] },
    ],
    clients: [
      { id: 'c-teman', name: 'Kopi Teman (café)', contact: 'Yudi · 0812-xxxx-2290' },
      { id: 'c-ruang', name: 'Kantor Ruang Kerja', contact: 'office@ruangkerja.example' },
      { id: 'c-hampers', name: 'Hampers Natal — Ibu Lina', contact: 'WhatsApp' },
    ],
    invoices: [
      { id: 'inv-012', number: 'INV-RS-012', clientId: 'c-teman', amount: 3_200_000, paid: 0, issued: '2026-12-04', due: '2026-12-18', status: 'sent', description: 'Wholesale beans, 8 kg house blend' },
      { id: 'inv-011', number: 'INV-RS-011', clientId: 'c-ruang', amount: 2_400_000, paid: 1_500_000, issued: '2026-11-20', due: '2026-12-04', status: 'partially_paid', description: 'Office coffee subscription, Dec' },
      { id: 'inv-013', number: 'INV-RS-013', clientId: 'c-hampers', amount: 4_750_000, paid: 0, issued: '2026-12-09', due: '2026-12-20', status: 'sent', description: '25 Christmas hampers' },
      { id: 'inv-010', number: 'INV-RS-010', clientId: 'c-ruang', amount: 2_400_000, paid: 2_400_000, issued: '2026-10-20', due: '2026-11-04', status: 'paid', description: 'Office coffee subscription, Nov' },
    ],
    cards: [
      { id: 'card-bca', accountId: 'bca-cc', issuer: 'BCA', limit: 45_000_000, statementDay: 28, dueDay: 15, statementBalance: 8_236_000, minimumPayment: 823_600, statementDate: '2026-11-28', dueDate: '2026-12-15', paidThisCycle: 0 },
      { id: 'card-cimb', accountId: 'cimb-cc', issuer: 'CIMB Niaga', limit: 20_000_000, statementDay: 3, dueDay: 21, statementBalance: 2_418_000, minimumPayment: 241_800, statementDate: '2026-12-03', dueDate: '2026-12-21', paidThisCycle: 1_000_000 },
    ],
    installments: [
      { id: 'inst-iphone', name: 'iPhone 17 Pro', provider: 'BCA 0% cicilan', accountId: 'bca-cc', original: 20_988_000, monthly: 1_749_000, totalMonths: 12, paidMonths: 4, nextDate: '2026-12-28', paysFrom: 'card', kind: 'card_installment' },
      { id: 'inst-ikea', name: 'IKEA desk & shelving', provider: 'Kredivo', accountId: 'kredivo', original: 3_600_000, monthly: 600_000, totalMonths: 6, paidMonths: 2, nextDate: '2027-01-04', paysFrom: 'cash', kind: 'paylater' },
      { id: 'inst-laptop', name: 'MacBook Air (family)', provider: 'Home Credit', original: 14_400_000, monthly: 1_200_000, totalMonths: 12, paidMonths: 9, nextDate: '2026-12-18', paysFrom: 'cash', kind: 'financing' },
    ],
    subscriptions: [
      { id: 'sub-netflix', name: 'Netflix Premium', amount: 186_000, currency: 'IDR', frequency: 'monthly', nextDate: '2026-12-14', accountId: 'bca-cc', categoryId: 'subscriptions', previousAmount: 169_000, detected: 'recurring_pattern' },
      { id: 'sub-spotify', name: 'Spotify Premium', amount: 64_000, currency: 'IDR', frequency: 'monthly', nextDate: '2026-12-18', accountId: 'jago', categoryId: 'subscriptions', detected: 'recurring_pattern' },
      { id: 'sub-icloud', name: 'iCloud+ 2 TB', amount: 159_000, currency: 'IDR', frequency: 'monthly', nextDate: '2026-12-22', accountId: 'cimb-cc', categoryId: 'subscriptions', detected: 'recurring_pattern' },
      { id: 'sub-gym', name: 'Fit Hub membership', amount: 449_000, currency: 'IDR', frequency: 'monthly', nextDate: '2026-12-15', accountId: 'jago', categoryId: 'health', detected: 'recurring_pattern' },
      { id: 'sub-notion', name: 'Notion Plus', amount: 1_000, currency: 'USD', frequency: 'monthly', nextDate: '2026-12-19', accountId: 'cimb-cc', categoryId: 'subscriptions', detected: 'manual' },
      { id: 'sub-figma', name: 'Figma Professional', amount: 14_400, currency: 'USD', frequency: 'yearly', nextDate: '2027-03-02', accountId: 'bca-cc', categoryId: 'subscriptions', detected: 'manual' },
    ],
    bills: [
      { id: 'bill-bpjs', name: 'BPJS Kesehatan', amount: 150_000, dueDate: '2026-12-12', accountId: 'bca', categoryId: 'health', essential: true },
      { id: 'bill-halo', name: 'Telkomsel Halo', amount: 200_000, dueDate: '2026-12-22', accountId: 'cimb-cc', categoryId: 'utilities', essential: true },
      { id: 'bill-ipl', name: 'Apartment IPL (Mama)', amount: 650_000, dueDate: '2026-12-20', accountId: 'bca', categoryId: 'gifts', essential: true },
      { id: 'bill-rent-jan', name: 'Rent — January', amount: 4_500_000, dueDate: '2027-01-01', accountId: 'bca', categoryId: 'housing', essential: true },
    ],
    loans: [
      { id: 'loan-dimas', direction: 'lent', party: 'Dimas Aditya', principal: 5_000_000, currency: 'IDR', date: '2026-08-15', dueDate: '2026-12-31', purpose: 'Laptop repair', accountId: 'bca', arrangement: 'Rp 1 jt monthly, end of month', status: 'active',
        schedule: [{ date: '2026-09-30', amount: 1_000_000 }, { date: '2026-10-31', amount: 1_000_000 }, { date: '2026-11-30', amount: 1_000_000 }, { date: '2026-12-31', amount: 2_000_000 }], reminders: ['3 days before', 'On due date'], notes: 'Paid Rp 500 rb of the November instalment; says the rest comes with December.' },
      { id: 'loan-sarah', direction: 'lent', party: 'Sarah Wijaya', principal: 1_500_000, currency: 'IDR', date: '2026-09-01', dueDate: '2026-11-15', purpose: 'Concert tickets (paid on her behalf)', accountId: 'jago', arrangement: 'One payment', status: 'active', reminders: ['On due date', 'Every 7 days when overdue'] },
      { id: 'loan-bima', direction: 'lent', party: 'Bima Santoso', principal: 2_000_000, currency: 'IDR', date: '2026-07-10', dueDate: '2026-09-10', purpose: 'Rent shortfall', accountId: 'bca', interestRate: 5, arrangement: 'One payment, 5% flat', status: 'active', reminders: [] },
      { id: 'loan-hendra', direction: 'borrowed', party: 'Om Hendra', principal: 10_000_000, currency: 'IDR', date: '2026-06-01', dueDate: '2027-04-20', purpose: 'Motorbike down payment', accountId: 'bca', arrangement: 'Rp 1 jt on the 20th, no interest', status: 'active',
        schedule: ['2026-12-20', '2027-01-20', '2027-02-20', '2027-03-20', '2027-04-20'].map((date) => ({ date, amount: 1_000_000 })), reminders: ['3 days before', 'On due date'] },
    ],
    loanRepayments: [
      { id: 'lr-d1', loanId: 'loan-dimas', date: '2026-09-30', principal: 1_000_000, interest: 0, accountId: 'bca', txId: 't-rep-d1' },
      { id: 'lr-d2', loanId: 'loan-dimas', date: '2026-10-31', principal: 1_000_000, interest: 0, accountId: 'bca', txId: 't-rep-d2' },
      { id: 'lr-d3', loanId: 'loan-dimas', date: '2026-11-30', principal: 500_000, interest: 0, accountId: 'gopay', txId: 't-rep-d3', note: 'Partial' },
      { id: 'lr-b1', loanId: 'loan-bima', date: '2026-09-10', principal: 2_000_000, interest: 100_000, accountId: 'bca', txId: 't-rep-b1' },
      ...MONTHS.map((m, i) => ({ id: `lr-h${i}`, loanId: 'loan-hendra', date: `${m}-20`, principal: 1_000_000, interest: 0, accountId: 'bca', txId: '' })),
    ],
    claims: [
      { id: 'cl-dinner', txId: 't-client-dinner', employer: 'PT Nusantara Digital', category: 'Client entertainment', purpose: 'Client dinner — Bank Arta', project: 'Bank Arta onboarding', amount: 1_850_000, expenseDate: '2026-12-05', deadline: '2026-12-15', status: 'to_submit', history: [{ status: 'to_submit', at: '2026-12-05' }], reminders: ['3 days before deadline', 'On deadline'], hasReceipt: true },
      { id: 'cl-flight', txId: 't-flight', employer: 'PT Nusantara Digital', category: 'Travel', purpose: 'Bali offsite flight', project: 'Q4 offsite', amount: 2_400_000, expenseDate: '2026-11-12', deadline: '2026-11-30', reference: 'EXP-26-1184', status: 'approved', history: [{ status: 'to_submit', at: '2026-11-12' }, { status: 'submitted', at: '2026-11-14' }, { status: 'approved', at: '2026-11-24', note: 'Approved by Finance (Mbak Tika)' }], reminders: ['Follow up every 7 days'], hasReceipt: true },
      { id: 'cl-hotel', txId: 't-hotel', employer: 'PT Nusantara Digital', category: 'Accommodation', purpose: 'Semarang workshop hotel', amount: 1_000_000, expenseDate: '2026-10-20', deadline: '2026-11-05', reference: 'EXP-26-1102', status: 'approved', history: [{ status: 'to_submit', at: '2026-10-20' }, { status: 'submitted', at: '2026-10-22' }, { status: 'approved', at: '2026-10-30' }], reminders: ['Follow up every 7 days'], hasReceipt: true },
      { id: 'cl-taxi', txId: 't-taxi', employer: 'PT Nusantara Digital', category: 'Transport', purpose: 'Client visit taxis', amount: 640_000, expenseDate: '2026-09-08', deadline: '2026-09-20', reference: 'EXP-26-0931', status: 'approved', history: [{ status: 'to_submit', at: '2026-09-08' }, { status: 'submitted', at: '2026-09-10' }, { status: 'approved', at: '2026-09-25' }], reminders: [], hasReceipt: true },
      { id: 'cl-snack', txId: 't-snack', employer: 'PT Nusantara Digital', category: 'Meals', purpose: 'Team meeting snacks', amount: 150_000, expenseDate: '2026-11-19', deadline: '2026-11-30', reference: 'EXP-26-1201', status: 'rejected', history: [{ status: 'to_submit', at: '2026-11-19' }, { status: 'submitted', at: '2026-11-20' }, { status: 'rejected', at: '2026-11-27', note: 'Snacks under Rp 200 rb are covered by the team budget' }], reminders: [], hasReceipt: false },
    ],
    reimbursementPayments: [
      { id: 'rp-taxi', claimId: 'cl-taxi', amount: 640_000, date: '2026-09-30', accountId: 'bca', reference: 'NDG-RMB-0930', txId: 't-rp-taxi' },
      { id: 'rp-h1', claimId: 'cl-hotel', amount: 500_000, date: '2026-11-05', accountId: 'bca', reference: 'NDG-RMB-1105', txId: 't-rp-h1' },
      { id: 'rp-h2', claimId: 'cl-hotel', amount: 300_000, date: '2026-11-28', accountId: 'bca', reference: 'NDG-RMB-1128', txId: 't-rp-h2' },
    ],
    trips: [
      { id: 'trip-tokyo', name: 'Tokyo winter', destination: 'Tokyo, Japan', currency: 'JPY', start: '2027-01-14', end: '2027-01-21', budget: 20_000_000, active: false, allocations: [{ categoryId: 'travel', amount: 12_000_000 }, { categoryId: 'dining', amount: 4_000_000 }, { categoryId: 'transport', amount: 1_500_000 }, { categoryId: 'shopping', amount: 2_500_000 }] },
      { id: 'trip-sg', name: 'Singapore weekend', destination: 'Singapore', currency: 'SGD', start: '2026-10-16', end: '2026-10-18', budget: 6_500_000, active: false, allocations: [{ categoryId: 'travel', amount: 4_000_000 }, { categoryId: 'dining', amount: 1_200_000 }, { categoryId: 'transport', amount: 400_000 }, { categoryId: 'shopping', amount: 900_000 }] },
    ],
    rates: [
      { currency: 'USD', idrPerUnit: '16245.50', source: 'Cached daily reference rate (simulated)', date: '2026-12-09' },
      { currency: 'SGD', idrPerUnit: '12480.50', source: 'Cached daily reference rate (simulated)', date: '2026-12-09' },
      { currency: 'JPY', idrPerUnit: '108.35', source: 'Cached daily reference rate (simulated)', date: '2026-11-28' },
    ],
    inbox: [
      { id: 'in-1', from: 'noreply@tokopedia.com', subject: 'Pembayaran berhasil untuk INV/20261209/MPL/4471', receivedAt: '2026-12-09T21:14', merchant: 'Tokopedia', amount: 327_500, currency: 'IDR', kind: 'payment_success', paymentMethod: 'BCA Visa •• 0932', reference: 'INV/20261209/MPL/4471', confidence: 'high', state: 'new', suggestedCategory: 'shopping', suggestedAccount: 'bca-cc' },
      { id: 'in-2', from: 'no-reply@grab.com', subject: 'Your GrabFood e-receipt', receivedAt: '2026-12-08T12:41', merchant: 'GrabFood', amount: 268_000, currency: 'IDR', kind: 'payment_success', paymentMethod: 'GoPay', reference: 'A-7KQ2M9', confidence: 'high', state: 'new', matchTxId: GRAB_MATCH, suggestedCategory: 'dining', suggestedAccount: 'gopay' },
      { id: 'in-3', from: 'info@shopee.co.id', subject: 'Pembayaran gagal — pesanan 2612100AB', receivedAt: '2026-12-10T07:02', merchant: 'Shopee', amount: 189_000, currency: 'IDR', kind: 'failed', paymentMethod: 'ShopeePay', reference: '2612100AB', confidence: 'high', state: 'new' },
      { id: 'in-4', from: 'noreply@traveloka.com', subject: 'Menunggu pembayaran: Hotel Gracery Shinjuku', receivedAt: '2026-12-09T09:30', merchant: 'Traveloka', amount: 9_840_000, currency: 'IDR', kind: 'pending', paymentMethod: 'Virtual account BCA', reference: 'TVL-1289904', confidence: 'medium', state: 'new', suggestedCategory: 'travel' },
      { id: 'in-5', from: 'info@account.netflix.com', subject: 'Your Netflix membership price is changing', receivedAt: '2026-11-02T03:00', merchant: 'Netflix', amount: 186_000, currency: 'IDR', kind: 'subscription', confidence: 'high', state: 'new' },
      { id: 'in-6', from: 'no_reply@email.apple.com', subject: 'Your receipt from Apple', receivedAt: '2026-12-07T05:12', merchant: 'Apple', amount: 79_000, currency: 'IDR', kind: 'purchase_confirmation', paymentMethod: 'CIMB Niaga •• 5510', reference: 'MXQ2N8L4K1', confidence: 'medium', state: 'new', suggestedCategory: 'entertainment', suggestedAccount: 'cimb-cc' },
      { id: 'in-7', from: 'noreply@agoda.com', subject: 'Booking cancelled — Hotel Indigo Bandung', receivedAt: '2026-12-01T16:20', merchant: 'Agoda', amount: 1_650_000, currency: 'IDR', kind: 'cancelled', reference: 'AG-77120931', confidence: 'high', state: 'new' },
    ],
    statement: buildStatement(),
    devices: [
      { id: 'dev-iphone', name: "Nadia's iPhone 16", kind: 'iphone', lastSeen: '2026-12-10T08:12', current: true },
      { id: 'dev-mac', name: 'MacBook Air (work)', kind: 'mac', lastSeen: '2026-12-09T22:40' },
      { id: 'dev-ipad', name: 'iPad mini (old)', kind: 'ipad', lastSeen: '2026-08-02T19:00' },
    ],
    conflicts: [
      { id: 'cf-1', entity: 'Transaction', label: 'Kaum Jakarta — Birthday dinner (Rara)', field: 'Amount', local: 'Rp 945.000', remote: 'Rp 954.000', localDevice: "Nadia's iPhone 16", remoteDevice: 'MacBook Air (work)', at: '2026-12-09T22:41' },
    ],
    audit: [
      { id: 'a-1', at: '2026-12-01T09:00', text: 'Adjusted Cash balance by +Rp 20.000 (counted wallet)' },
      { id: 'a-2', at: '2026-11-28T10:02', text: 'Recorded reimbursement payment Rp 300.000 for "Semarang workshop hotel"' },
    ],
    outbox: 0,
    opIds: [],
    gmailConnected: false,
  };
}

// Link the GrabFood inbox item to the existing transaction (high-confidence match) after txs exist.
const grab = txs.find((t) => t.merchant === 'GrabFood' && t.date.startsWith('2026-12-08'));
export const GRAB_MATCH = grab?.id ?? '';
