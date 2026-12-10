// Deterministic capture parser (no AI). Indonesian + English keywords, merchant aliases, account hints.
import { parseAmountID } from './money';
import type { TxKind } from './types';

const CATEGORY_RULES: [RegExp, string][] = [
  [/kopi|coffee|kenangan|fore|starbucks|tuku|janji jiwa|latte/, 'coffee'],
  [/makan|lunch|dinner|sarapan|breakfast|sate|bakmi|nasi|grabfood|gofood|resto|warung|sushi|hokben|bakso/, 'dining'],
  [/grab(?!food)|gojek|gocar|goride|ojol|taxi|taksi|bluebird|krl|mrt|transjakarta|bensin|parkir|tol\b/, 'transport'],
  [/superindo|alfamart|indomaret|ranch|hero|groceries|belanja dapur|sayur|pasar/, 'groceries'],
  [/tokopedia|shopee|uniqlo|zalora|lazada|baju|sepatu|shopping/, 'shopping'],
  [/pln|listrik|token|indihome|internet|pulsa|telkomsel|air pdam/, 'utilities'],
  [/cgv|xxi|bioskop|movie|nonton|concert|konser|timezone/, 'entertainment'],
  [/netflix|spotify|youtube|icloud|langganan|subscription/, 'subscriptions'],
  [/kado|gift|hadiah|angpao|arisan/, 'gifts'],
  [/gym|dokter|apotek|obat|bpjs|klinik/, 'health'],
  [/gaji|salary/, 'salary'],
  [/freelance|fee|honor|proyek|project|konsultasi/, 'freelance'],
];
const ACCOUNT_RULES: [RegExp, string][] = [
  [/gopay/, 'gopay'], [/\bbca\b(?!.*(kartu|cc|visa))/, 'bca'], [/jago/, 'jago'], [/cash|tunai|uang tunai/, 'cash'],
  [/kartu kredit|\bcc\b|visa|credit card/, 'bca-cc'], [/cimb|niaga/, 'cimb-cc'], [/ovo|dana|shopeepay/, 'gopay'],
];
const MERCHANTS = ['Kopi Kenangan', 'Fore Coffee', 'Starbucks', 'Tuku', 'Gojek', 'Grab', 'GrabFood', 'Superindo', 'Indomaret', 'Alfamart', 'Tokopedia', 'Shopee', 'Uniqlo', 'PLN', 'CGV', 'Netflix', 'Sate Khas Senayan', 'Bakmi GM', 'HokBen'];

export interface Parsed {
  amount: number | null; categoryId?: string; accountId?: string; merchant?: string; kind: TxKind; description: string;
  confidence: 'high' | 'medium' | 'low'; found: string[];
}

export function parseCapture(input: string): Parsed {
  const text = input.toLowerCase().replace(/hey siri,?|log an expense of|catat( pengeluaran)?/g, ' ');
  // Spoken English amounts: "75 thousand", "1.2 million"
  const spoken = text.replace(/(\d+(?:[.,]\d+)?)\s*thousand/, '$1rb').replace(/(\d+(?:[.,]\d+)?)\s*million/, '$1jt');
  const amount = parseAmountID(spoken);
  const categoryId = CATEGORY_RULES.find(([re]) => re.test(text))?.[1];
  const accountId = ACCOUNT_RULES.find(([re]) => re.test(text))?.[1];
  const merchant = MERCHANTS.find((m) => text.includes(m.toLowerCase()));
  const kind: TxKind = /gaji|salary|terima|received|income|dibayar/.test(text) || categoryId === 'salary' || categoryId === 'freelance' ? 'income' : 'expense';
  const found = [amount !== null && 'amount', categoryId && 'category', accountId && 'account', merchant && 'merchant'].filter(Boolean) as string[];
  const confidence = amount !== null && categoryId && accountId ? 'high' : amount !== null && (categoryId || merchant) ? 'medium' : 'low';
  const description = input.replace(/\s+/g, ' ').trim().slice(0, 60);
  return { amount, categoryId, accountId, merchant, kind, description, confidence, found };
}
