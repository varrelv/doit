# doit — prototype (Stage 3)

Premium, local-first personal finance for Indonesia. **This is the interactive UI prototype for review**, built on realistic mock data. Nothing connects to a bank, Gmail or a server.

```
cd doit
npm install
npm run dev     # http://localhost:5174  (also on your LAN IP, e.g. http://192.168.1.120:5174, for iPhone)
npm test        # financial engine tests
npm run build   # production build in dist/
```

Sample "today" is **Thu 10 Dec 2026**, payday the 25th. Your changes persist in the browser (localStorage). **Profile → Prototype lab** switches theme, simulates offline / loading / failures / a brand-new user, and resets the sample data.

Architecture, audit and data model: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What is real vs simulated

| Area | Status |
|---|---|
| Financial engine (`src/domain/engine.ts`): balances, Safe-to-Spend, transfers, refunds, card/instalment treatment, loans (principal vs interest), reimbursements, business P&L, owner withdrawals, net worth, insights, forecast, calendar | **Implemented and unit-tested** (16 tests). Every number in the UI comes from here. |
| Integer money, FX with BigInt rounding, Indonesian amount parser ("75rb", "1,2jt") | Implemented, tested |
| Text capture parser (deterministic rules, confidence levels) | Implemented |
| Voice capture | Uses the browser's real speech recognition where available; a sample transcript otherwise |
| Idempotent operations (retries don't duplicate payments), tombstone deletes, audit log | Implemented in the prototype reducer |
| Photo / receipt OCR | **Simulated** (fixed sample result). Tesseract.js planned for Stage 6 |
| BCA statement PDF parsing | **Simulated** with a statement generated from the mock ledger; the reconcile screen and its math are real |
| Gmail receipt inbox | **Simulated**; no Google account is contacted |
| Sync, devices, conflicts, encryption | **Simulated** UI; outbox drains on a timer. Architecture in docs §2.6–2.7 |
| Exchange rates | Fixed sample rates labelled with source and date |
| Persistence | localStorage stand-in; IndexedDB (Dexie) in Stage 5 |
| Push notifications | Not implemented (in-app reminders only); needs installed PWA + push server |
| Liquid Glass components | Not used yet: the kit needs React 19 + Tailwind v4. Look reproduced in CSS (the kit's own non-WebGL fallback). |
| UI copy | English with Indonesian number/date formats; full Indonesian translation planned |

`scripts/make-icon.mjs` regenerates the iPhone home-screen icon.
