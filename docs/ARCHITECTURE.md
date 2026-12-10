# doit — Audit, Product Architecture & Prototype Notes

Status: **Stage 1 (audit) and Stage 2 (architecture) are proposals for review. Stage 3 is a UI prototype with mock data.** Nothing here is connected to a real bank, Gmail account, server or payment system.

---

## 1. Stage 1 — Repository & environment audit

| Item | Finding |
|---|---|
| Location | `Documents/shelf` (OneDrive). Not a git repository; git is not installed on this machine. |
| What is there | **Shelf**, a separate, working local-first reading app (Vite 5, React 18, TypeScript 5.6, Dexie 4 / IndexedDB, react-router 6, Vitest, epub.js, optional Supabase social layer, hand-written service worker + manifest). ~4,800 lines of source. |
| doit code | None. No doit branding, logo, data model or design references exist. |
| Relationship | Shelf is a different product. Overwriting it would destroy working software, so doit is built in its own folder `shelf/doit/` with its own `package.json`. Shelf is untouched. Recommendation: move `doit/` to its own folder and git repository before Stage 5. |
| Reusable from Shelf | Stack choice and conventions (Vite + React + TS + Vitest, Dexie for IndexedDB), PWA service-worker pattern (network-first navigation, cache-first hashed assets), backup/export approach, mock-server-for-integrations testing approach. |
| Known limitations of that stack | React 18 (Liquid Glass needs React 19); no Tailwind (Liquid Glass needs Tailwind v4); no backend yet. |
| Environment | Windows 11, Node 26, npm 11. PowerShell 5.1 corrupts UTF-8 when rewriting files, so files are edited with Node/editor tools only. |

### Liquid Glass library review
The kit (liquidglass.onemorethink.dev) is **copy-in source, not an npm package** (installed through a shadcn registry). It requires **React 19, Tailwind CSS v4, an `@/` alias, and WebGL2**; some components depend on `@ui-sdk/*` (self-described beta) and Switch/Checkbox/Slider pull in `three`. Every component falls back to a plain frosted CSS look without WebGL2, and reduced motion is documented throughout. The page states no licence for the kit itself — **to verify in the GitHub repo before shipping.**

**Decision for the prototype:** reproduce the restrained frosted look in plain CSS (equivalent to the kit's own fallback), so the product direction can be judged without a React 19/Tailwind migration. **Proposal for Stage 5:** upgrade to React 19 and adopt a small set — Slide to Confirm (record repayment / confirm import), Tabs, Toast, Dialog, Date Reel — after the licence check; keep everything else as our own components.

---

## 2. Stage 2 — Product architecture

### 2.1 Information architecture

```
Home ─ Safe-to-Spend (inspectable) · balances · this month · upcoming · plans · reminders · income · insight
Activity ─ Transactions (search, filters) · Calendar · Inbox (Gmail) · Reconcile · Import (BCA)
Wishlist ─ items · savings timeline · impact on Safe-to-Spend
Insights ─ Overview · Spending · Income · Side business · Net worth
Profile ─ Accounts · Pocket Plans · Goals · Income sources · Side business · Cards & installments ·
          Subscriptions · Loans & lending · Reimbursements · Travel mode · Devices & sync ·
          Backup · Integrations · Settings
Capture (floating ＋, available everywhere) ─ manual · text · voice · photo/screenshot · PDF
```
On iPhone the five tabs are the spec's Home / Activity / Wishlist / Insights / Profile, with a floating Capture button. Home has a "Pockets" grid so Plans, Goals, Loans, Reimbursements, Income and Accounts are one tap away. On desktop a sidebar lists every module, grouped (Overview, Money, Plan, Commitments, Capture & import, You).

### 2.2 Key user journeys (all walkable in the prototype)
1. **Can I spend tonight?** Home → Safe-to-Spend → breakdown (what was subtracted, what was deliberately *not* counted).
2. **Log a lunch one-handed.** ＋ → keypad → category → account → Save.
3. **Work expense.** Add expense → "Work · reimbursable" → linked claim created (one claim, no second expense) → deadline reminder → submit → record partial payments → closed.
4. **Lend to a friend.** Loans → Money I lent → New → repayments recorded over time (principal vs interest).
5. **Month-end statement.** Import → BCA PDF → parse → reconcile (matched / new / possible duplicates / missing / balance check) → confirm.
6. **Gmail receipts.** Connect (explicit consent) → Inbox → confirm / match / dismiss; failed and cancelled payments never become expenses.
7. **Reallocate.** Pocket Plan → Flex → move IDR 200.000 shopping → dining; total unchanged.
8. **Side business month.** Side business → revenue, expenses, invoices, owner withdrawal → estimated profit vs cash actually taken home.

### 2.3 Data model (normalized; stable UUIDs; every row has `createdAt`, `updatedAt`, `deletedAt`, `version`, `deviceId`)
Money is stored as **integer minor units** (`amountMinor`, plus `currency`). IDR has no minor unit in practice, so IDR values are whole rupiah; USD/JPY/SGD use their ISO exponents. Arithmetic is integer-only; FX conversion uses a rate stored as a decimal string, rounded once with banker's rounding, and the rate id is saved on the transaction.

| Group | Entities |
|---|---|
| Core | User, Device, Account (`type`: bank/cash/ewallet/credit_card/savings/investment/asset/liability, `scope`: personal/business, `restricted`), Category, Merchant (+ aliases), Attachment, AuditLog, ExchangeRate (source, fetchedAt) |
| Ledger | **Transaction** (canonical; one financial impact), **TransactionEvidence** (manual, gmail, receipt, statement, screenshot, voice — many per transaction), RecurringTransaction |
| Planning | PocketPlan (time/activity/event/purchase/goal), Budget, BudgetAllocation, FlexMove (audit of reallocations), SavingsGoal, WishlistItem |
| Commitments | CreditCard, CreditCardStatement, Installment, Subscription, FinancialCommitment (generic scheduled obligation) |
| Income & business | IncomeSource, IncomeRecord (expected→received), Client, Invoice, BusinessExpense (view over Transaction with `scope=business`), OwnerWithdrawal (Transaction kind) |
| Loans | Loan (`direction`: lent/borrowed), LoanParty, LoanRepayment (principal + interest), LoanInstallment |
| Reimbursements | ReimbursementClaim, ReimbursementPayment, ReimbursementStatusHistory, ReimbursementReminder, Employer, WorkProject; `Transaction.classification`: personal / work_reimbursable / work_non_reimbursable |
| Sync | SyncOperation (outbox), SyncConflict, SyncCursor |

**Transaction** fields: `id, occurredAt, amountMinor, currency, fx {rateId, idrMinor}, kind, accountId, counterAccountId?, merchantId?, payer?, description, categoryId?, paymentMethod, status (pending/completed/failed/cancelled), source, classification, scope, links {refundOf, loanId, claimId, invoiceId, installmentId, incomeRecordId}, principalMinor?, interestMinor?, notes, evidenceIds[]`.

`kind` ∈ expense, income, transfer, refund, cc_payment, loan_out, loan_in, loan_repayment_received, loan_repayment_paid, reimbursement_payment, business_revenue, business_expense, owner_withdrawal, adjustment.

### 2.4 Accounting rules (implemented in `src/domain/engine.ts`, never in UI)
| Kind | Account effect | Counts as spending? | Counts as income? |
|---|---|---|---|
| expense | −account (card: +debt) | yes, if personal & completed (minus refunds) | — |
| refund | +account | offsets original expense | no |
| transfer / cc_payment | −from, +to | **no** | **no** |
| income | +account | — | yes |
| loan_out | −account, +receivable | no | — |
| loan_repayment_received | +account, −receivable | — | interest part only |
| loan_in | +account, +liability | — | no |
| loan_repayment_paid | −account, −liability | interest part only | — |
| reimbursement_payment | +account, −claim receivable | — | **no** (not salary) |
| business_revenue / business_expense | business account | business P&L only (opt-in to personal reports) | business P&L only |
| owner_withdrawal | −business, +personal | no (not a business expense) | no (not new income) |

Pending ≠ completed; failed/cancelled have no effect. Installments: the purchase is one expense at purchase date; monthly instalments are card debt movements, never new expenses. Card purchases raise card debt; the card payment is a transfer — never double-counted.

### 2.5 Safe-to-Spend (until next payday)
```
  liquid cash   (personal, active, unrestricted bank + cash + e-wallet)
− bills & subscriptions due before payday that debit cash (card-billed ones are already in card debt)
− credit-card amount due before payday (statement balance, not individual purchases)
− instalments/PayLater due from cash before payday
− loan repayments I owe before payday
− savings commitments still to transfer this cycle
− remaining essential allocations (groceries, transport…)
= Safe-to-Spend  → also shown per day until payday
```
Explicitly **not counted** (and listed on the breakdown): expected income, unpaid invoices, pending/approved reimbursements, money lent, business receivables and business cash, restricted balances. A commitment already reflected in a balance (e.g. a subscription billed to a card) is subtracted once, via the card due amount.

### 2.6 Local-first sync
- **Client:** IndexedDB via Dexie. Every write = one Dexie transaction that writes the record **and** an outbox `SyncOperation {opId (UUID), entity, entityId, baseVersion, patch, createdAt}`.
- **Transport:** batched `POST /sync/push` (≤100 ops) with `Idempotency` by `opId`; server stores processed opIds, so retries never duplicate. `GET /sync/pull?cursor=` returns changes since a server sequence number. An op is marked synced **only on server ack**. Exponential backoff with jitter; Background Sync where supported, otherwise on focus/online.
- **Conflicts:** field-level 3-way merge. Non-financial fields (notes, tags, colour) merge or last-write-wins; **financial fields** (amount, currency, account, date, status, repayment/reimbursement amounts) on both sides → `SyncConflict` shown to the user. Never silent overwrite.
- **Deletes:** tombstones (`deletedAt`) kept ≥90 days and until every active device has acknowledged.
- **Devices:** registration with a device key; revocation invalidates its session and refresh tokens.
- **Server:** Cloudflare Workers + D1 (row metadata + encrypted payload blobs) + R2 (encrypted attachments). Cloudflare Pages for the PWA.

### 2.7 Security & privacy
- Payloads encrypted client-side with AES-GCM (Web Crypto) under a data key; the data key is wrapped by a key derived from the user's passphrase (PBKDF2/Argon2-wasm) and by each device key. The server sees metadata needed for sync (ids, versions, timestamps) only. **This is end-to-end only if the passphrase is never sent to the server** — key recovery then needs a recovery code; this trade-off must be accepted before we call it E2EE.
- Gmail: OAuth with `gmail.readonly`. **Token exchange and refresh must happen in the Worker** (client secret can't live in the PWA); refresh tokens encrypted at rest in D1 with a Worker secret, separate from financial data. Only messages matching financial queries are fetched; we store extracted fields + message id, not bodies.
- Auth: passkeys (WebAuthn) or email magic link; short-lived session tokens; per-device refresh tokens.
- Local: optional app lock (passkey/PIN), backup files encrypted with the passphrase.

### 2.8 Integrations (all local processing, no paid AI)
| Integration | Approach |
|---|---|
| Text/voice capture | Web Speech API where available (Safari supports it on iOS with a network round-trip to Apple — disclose); deterministic Indonesian parser ("makan siang 75rb gopay", "75 ribu", "1,2jt"). |
| Receipt / screenshot OCR | Tesseract.js (ind+eng) in a Web Worker, lazy-loaded (~10 MB language data, cached). |
| PDF statements | PDF.js text layer → BCA line parser; OCR fallback for scanned pages. Parser interface `StatementParser { bank, detect(text), parse(text) }` so Mandiri/BRI/BNI plug in later. |
| Gmail | Incremental via `historyId`; first scan ≤12 months with query of known senders/keywords; template extractors per merchant (Tokopedia, Shopee, Grab, Gojek, Traveloka, Apple, Netflix, Spotify…) + generic amount/date rules. |
| FX | Cached daily rates with source + date (candidate: a free ECB-based API, to verify terms). Offline: last cached rate, labelled stale; never invented. |
| Apple Shortcuts | Shortcut opens `https://<app>/capture?text=…` or shares image to a Shortcut that opens the PWA capture URL. A PWA can't register Share Sheet or Siri intents itself. |

### 2.9 Notifications
Local reminder schedule computed from commitments (due dates, loan repayments, claim deadlines). Delivered via in-app reminder centre always; Web Push only for **installed** iOS 16.4+ PWAs and requires a push server (Worker + VAPID) — scheduled local notifications without a server are not available on iOS. Planned: Worker cron sends push from an encrypted reminder schedule (dates and labels only).

### 2.10 Risks & dependencies
1. iOS can evict PWA storage → `navigator.storage.persist()`, backup reminders, sync as the real safety net.
2. Gmail `gmail.readonly` is a **restricted scope**: production use for other users requires Google verification and a security assessment (cost/time). For personal use, the app can stay in "testing" mode with up to 100 test users.
3. BCA PDF layouts change; scanned statements reduce accuracy → always review before saving.
4. Web Speech on iOS is not offline.
5. E2EE + key recovery UX.
6. Cloudflare free tier limits (D1 storage/rows read, Workers requests) — to verify current quotas before Stage 6.

---

## 3. Stage 3 — Prototype

Run: `cd doit && npm install && npm run dev` → http://localhost:5174 (LAN address printed for iPhone testing).

- **Mock data** (`src/data/mock.ts`): one realistic user, "today" fixed to **Thu 10 Dec 2026**, payday the 25th, five months of history.
- **Engine** (`src/domain/`): the real calculation layer (balances, Safe-to-Spend, budgets, loans, reimbursements, business P&L, net worth, insights), with unit tests (`npm test`). The prototype UI reads every number from it.
- **State**: in-memory reducer persisted to `localStorage` (stand-in for Dexie). Profile → Prototype lab resets data and simulates offline, empty, loading and error states.
- **Simulated integrations** are labelled "Prototype · simulated" in the UI. No network calls are made.
