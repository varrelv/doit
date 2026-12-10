# doit: design principles

**Minimal by default, detailed on demand, powerful underneath.**
The aim is to show less, with everything important one tap away. It is not a better-organised dashboard.

## 1. Two doors
- **+ records money.** Tap it and only the slide shows: left is expense (−), right is income (+). Once you choose, the card opens. The top row is the amount. The second row is scan, voice and import statements, shown as icons only.
- **The balance card is everything else.** It opens the overview, where you see things and also set them up (accounts, categories, settings). Nothing else sits on the home screen.

## 2. Show one thing, expand on tap
- Each screen leads with one headline number. Details come after.
- Choices hide behind one pill that unfolds: period, status, theme. Never show a row of pills or a segmented bar when a single pill will do.
- Rows open details and actions. The rows themselves carry no buttons.
- **Every data row is a `SwipeRow`** (`Rows.tsx`):
  - Tap opens details.
  - Swipe left shows Edit; a long swipe opens it.
  - Swipe right shows Delete. Delete always asks first, then offers Undo.
  - Long-press (or right-click) starts selecting several rows; a glass bar counts them and deletes them together.
  - From the keyboard, tabbing onto Edit or Delete slides them into view.
  - Details and editing open in the one shared sheet (`RowsHost`, `Sheet.tsx`). Never build a one-off row or sheet.
- **The balance card opens into a stack of account cards** (`Stack.tsx`):
  - Tap the stack to fan the accounts out.
  - Tap an account to see its details.
  - Edit changes its name, colour and icon.
  - Each card wears the account's own colour, with black or white type chosen for contrast.

## 3. Every data view has a period
- **Charts and totals over time** have a period pill. Past periods are *Last 7 days*, *Last 4 weeks*, *Last 6 months* and *Custom range*. Future-facing views use *Next…* periods.
- **Snapshots** need no picker: balance, accounts, net worth, goal progress.
- **Income vs expense** is two overlapping areas on one scale that starts at 0: green and solid is in, red and dashed is out.
- **Every chart has:**
  - a heading that asks its question ("Money in vs out", "Where did it go?")
  - its period and "As of" date
  - an empty state that suggests a longer period
  - a value on hover or keyboard focus
  - "Show numbers" for the same data as a table
- **Colour is never the only cue:** add a +/− sign, a dash or a label. Chart colours keep 3:1 contrast against the background.

## 4. Real Liquid Glass, nothing faked
- Interactive surfaces use the kit's glass: the balance card, the + popover, every drop-down.
- A CSS blur is only the labelled fallback when WebGL2 is missing, never the glass itself.
- The red Rp 100.000 gradient lives on the glass card and follows it as it morphs.

## 5. Look
- **Type:** Helvetica. Black and white, with the Rp 100.000 colours as accents: red `#c81f4a` for out and warnings, teal `#0f7f73` for in and progress, plus pink and peach for chart series.
- **Four text sizes only:** 13 (meta), 16 (body, row names, amounts), 22 (titles, typed amount), 40 (headline figures). The only exception is the − and + glyphs, which are drawn as icons.
- **Icons:** bold line icons with no circle around them. A transaction row is icon, name and amount. The icon says the category, so the category isn't written out. Amounts are bold, matching the icon's stroke.
- **Goals** are boards: a coloured cover, the goal's icon, and the percent saved.

## 5b. Money colour, everywhere
- **Money in is green** (`--pos`, #16834a) and starts with +. **Money out is red** (`--neg`, #c81f4a) and starts with −. This covers amounts, totals, chart lines and areas, and the add-card sign.
- **Neutral money stays ink:** balance, net worth, savings, account balances.
- **No colour that isn't the money:** rejected, cancelled or excluded items are muted grey. The spending ring uses only shades of red.

## 6. Copy: as few words as possible
- Write "Balance", not "Current balance". Use + and −, never ±. Put no text under icons that are already clear.
- Notes are one short line ("Excludes pending.").

## 7. How we build
- Reuse what already exists. Make the smallest change, add no dependencies, avoid refactors.
- Keep the IDR, Indonesian-locale and integer-money rules.
- Claim something works only after it has been checked in the running preview.

## Shapes and glass
- **Corners:** 28 for sheets, 24 for cards, 16 for tiles and inputs, 12 for menu rows, fully round for pills.
- **Liquid Glass goes on small things that float over content:** the balance card, drop-downs, and the selection and undo bar.
- **Sheets that hold reading content stay solid.** Glass under a full sheet let the rows behind show through and failed contrast, so it was tried and removed.
