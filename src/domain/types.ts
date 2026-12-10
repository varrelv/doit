// Domain types. Money is always integer minor units (IDR: whole rupiah).
export type ID = string;
export type ISODate = string; // 'YYYY-MM-DD' or full ISO

export type Currency = 'IDR' | 'USD' | 'SGD' | 'JPY';

export type AccountType = 'bank' | 'cash' | 'ewallet' | 'credit_card' | 'savings' | 'investment' | 'asset' | 'liability';

export interface Account {
  id: ID;
  name: string;
  institution: string;
  type: AccountType;
  scope: 'personal' | 'business';
  currency: Currency;
  openingBalance: number; // minor units; for credit cards: negative = debt
  color: string;
  restricted?: boolean; // e.g. time deposit, locked savings
  estimated?: boolean; // asset values that are estimates, not balances
  active: boolean;
  notes?: string;
  mask?: string;
}

export type TxKind =
  | 'expense' | 'income' | 'transfer' | 'refund' | 'cc_payment'
  | 'loan_out' | 'loan_in' | 'loan_repayment_received' | 'loan_repayment_paid'
  | 'reimbursement_payment' | 'business_revenue' | 'business_expense' | 'owner_withdrawal'
  | 'adjustment';

export type TxStatus = 'completed' | 'pending' | 'failed' | 'cancelled';
export type Classification = 'personal' | 'work_reimbursable' | 'work_non_reimbursable';
export type EvidenceSource = 'manual' | 'gmail' | 'receipt' | 'statement' | 'screenshot' | 'voice' | 'text' | 'shortcut';

export interface Evidence {
  id: ID;
  source: EvidenceSource;
  label: string;
  capturedAt: ISODate;
  reference?: string;
}

export interface Transaction {
  id: ID;
  date: ISODate; // ISO datetime
  kind: TxKind;
  amount: number; // positive minor units, in `currency`
  currency: Currency;
  idrAmount?: number; // converted (for foreign currency), with rate below
  fxRate?: string;
  fxRateDate?: ISODate;
  accountId: ID;
  toAccountId?: ID; // transfers, cc payments, owner withdrawals
  merchant?: string;
  description: string;
  categoryId?: ID;
  status: TxStatus;
  classification: Classification;
  paymentMethod?: string;
  evidence: Evidence[];
  notes?: string;
  links?: { refundOf?: ID; loanId?: ID; claimId?: ID; invoiceId?: ID; installmentId?: ID; incomeSourceId?: ID; tripId?: ID };
  principal?: number; // loan repayments
  interest?: number;
  createdAt: ISODate;
  updatedAt: ISODate;
  version: number;
  deletedAt?: ISODate; // tombstone
}

export interface Category {
  id: ID;
  name: string;
  group: 'essential' | 'lifestyle' | 'financial' | 'income' | 'business' | 'work';
  icon: string;
  color: string;
}

export type PlanType = 'time' | 'activity' | 'event' | 'purchase' | 'goal';
export interface Allocation { categoryId: ID; amount: number }
export interface PocketPlan {
  id: ID;
  name: string;
  type: PlanType;
  period: string; // human label
  start: ISODate;
  end: ISODate;
  allocations: Allocation[];
  essential?: boolean; // reserved in Safe-to-Spend
  emoji: string;
  includeTxIds?: ID[]; // manual reassignment
  strict?: boolean; // count only includeTxIds (purchase plans)
}

export interface FlexMove { id: ID; planId: ID; from: ID; to: ID; amount: number; at: ISODate }

export interface Goal {
  id: ID; name: string; kind: string; target: number; saved: number; monthly: number; targetDate: ISODate;
  accountId?: ID; emoji: string; contributedThisCycle: number;
}

export type WishStatus = 'considering' | 'saving' | 'ready' | 'purchased';
export interface WishlistItem {
  id: ID; name: string; price: number; saved: number; category: string; priority: 'low' | 'medium' | 'high';
  desiredDate: ISODate; status: WishStatus; url?: string; image: string; monthly: number;
}

export type IncomeType = 'employment' | 'freelance' | 'consulting' | 'side_hustle' | 'small_business' | 'commission' | 'rental' | 'other';
export interface IncomeSource {
  id: ID; name: string; type: IncomeType; payer: string; expected: number; frequency: 'monthly' | 'weekly' | 'irregular' | 'one_time';
  payDay?: number; accountId: ID; withholding?: number; active: boolean; notes?: string;
}
export type IncomeStatus = 'expected' | 'invoiced' | 'partially_received' | 'received' | 'overdue' | 'cancelled';
export interface IncomeRecord {
  id: ID; sourceId: ID; label: string; expected: number; received: number; dueDate: ISODate; status: IncomeStatus; txIds: ID[];
}

export interface Client { id: ID; name: string; contact: string }
export interface Invoice {
  id: ID; number: string; clientId: ID; amount: number; paid: number; issued: ISODate; due: ISODate;
  status: 'draft' | 'sent' | 'partially_paid' | 'paid' | 'overdue'; description: string;
}

export interface CreditCard {
  id: ID; accountId: ID; issuer: string; limit: number; statementDay: number; dueDay: number;
  statementBalance: number; minimumPayment: number; statementDate: ISODate; dueDate: ISODate; paidThisCycle: number;
}

export interface Installment {
  id: ID; name: string; provider: string; accountId?: ID; original: number; monthly: number; totalMonths: number;
  paidMonths: number; nextDate: ISODate; paysFrom: 'card' | 'cash'; kind: 'card_installment' | 'paylater' | 'financing';
}

export interface Subscription {
  id: ID; name: string; amount: number; currency: Currency; frequency: 'monthly' | 'yearly'; nextDate: ISODate;
  accountId: ID; categoryId: ID; previousAmount?: number; detected: 'manual' | 'recurring_pattern';
}

export interface Bill { id: ID; name: string; amount: number; dueDate: ISODate; accountId: ID; categoryId: ID; essential: boolean }

export type LoanStatus = 'active' | 'partially_repaid' | 'fully_repaid' | 'overdue' | 'restructured' | 'written_off' | 'cancelled';
export interface Loan {
  id: ID; direction: 'lent' | 'borrowed'; party: string; principal: number; currency: Currency; date: ISODate; dueDate: ISODate;
  purpose: string; accountId: ID; interestRate?: number; arrangement: string; notes?: string; status: LoanStatus;
  schedule?: { date: ISODate; amount: number }[];
  reminders: string[];
}
export interface LoanRepayment { id: ID; loanId: ID; date: ISODate; principal: number; interest: number; accountId: ID; txId: ID; note?: string }

export type ClaimStatus = 'to_submit' | 'submitted' | 'under_review' | 'approved' | 'rejected' | 'partially_reimbursed' | 'reimbursed' | 'cancelled';
export interface ReimbursementClaim {
  id: ID; txId: ID; employer: string; category: string; purpose: string; project?: string; amount: number;
  expenseDate: ISODate; deadline: ISODate; reference?: string; status: ClaimStatus; notes?: string;
  history: { status: ClaimStatus; at: ISODate; note?: string }[];
  reminders: string[];
  hasReceipt: boolean;
}
export interface ReimbursementPayment { id: ID; claimId?: ID; amount: number; date: ISODate; accountId: ID; reference?: string; txId: ID }

export interface Trip {
  id: ID; name: string; destination: string; currency: Currency; start: ISODate; end: ISODate; budget: number; // IDR
  allocations: Allocation[]; active: boolean;
}

export interface ExchangeRate { currency: Currency; idrPerUnit: string; source: string; date: ISODate }

export interface InboxItem {
  id: ID; from: string; subject: string; receivedAt: ISODate; merchant: string; amount: number; currency: Currency;
  kind: 'payment_success' | 'purchase_confirmation' | 'pending' | 'failed' | 'cancelled' | 'refund' | 'subscription' | 'invoice';
  paymentMethod?: string; reference?: string; confidence: 'high' | 'medium' | 'low'; matchTxId?: ID; state: 'new' | 'added' | 'linked' | 'dismissed';
  suggestedCategory?: ID; suggestedAccount?: ID;
}

export interface StatementLine {
  id: ID; date: ISODate; description: string; debit: number; credit: number; balance: number; reference?: string;
  result: 'matched' | 'new' | 'duplicate' | 'missing'; matchTxId?: ID; confidence?: 'high' | 'medium' | 'low';
  suggestedKind?: TxKind; decision?: 'accept' | 'skip';
}

export interface Device { id: ID; name: string; kind: 'iphone' | 'mac' | 'windows' | 'ipad'; lastSeen: ISODate; current?: boolean; revoked?: boolean }
export interface SyncConflict { id: ID; entity: string; label: string; field: string; local: string; remote: string; localDevice: string; remoteDevice: string; at: ISODate }
export interface AuditEntry { id: ID; at: ISODate; text: string }

export interface DataState {
  today: ISODate;
  payday: ISODate;
  user: { name: string; email: string };
  accounts: Account[];
  transactions: Transaction[];
  categories: Category[];
  plans: PocketPlan[];
  flexMoves: FlexMove[];
  goals: Goal[];
  wishlist: WishlistItem[];
  incomeSources: IncomeSource[];
  incomeRecords: IncomeRecord[];
  clients: Client[];
  invoices: Invoice[];
  cards: CreditCard[];
  installments: Installment[];
  subscriptions: Subscription[];
  bills: Bill[];
  loans: Loan[];
  loanRepayments: LoanRepayment[];
  claims: ReimbursementClaim[];
  reimbursementPayments: ReimbursementPayment[];
  trips: Trip[];
  rates: ExchangeRate[];
  inbox: InboxItem[];
  statement: { fileName: string; period: string; account: ID; opening: number; closing: number; lines: StatementLine[]; state: 'none' | 'parsed' | 'reconciled' };
  devices: Device[];
  conflicts: SyncConflict[];
  audit: AuditEntry[];
  outbox: number;
  opIds: string[]; // processed operation ids (idempotency)
  gmailConnected: boolean;
}
