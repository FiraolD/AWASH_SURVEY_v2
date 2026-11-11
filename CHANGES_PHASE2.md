# Phase 2 – Report editor

**Apply Phase 1 first.** These files are built on top of the Phase 1 versions of `ReportForm.tsx`, `items.ts` and
`reports.ts` and will overwrite them. Unzip into the project root. `phase2.diff` shows every change against Phase 1.

## What changes for the surveyor
| Before | Now |
|---|---|
| Every "Replace" opened a dialog; "Repair" opened a dialog just for an optional remark | One click adds the part. Replace has two buttons, **New** and **Used** (the choice stays explicit); Repair is one button. Origin / salvage / remark are edited on the row afterwards |
| Keyboard: Enter opened the dialog | **Enter** = Replace (new) · **Ctrl+Enter** = Replace (used) · **Shift+Enter** = Repair |
| Tick-box "Ask for details when adding" | Brings the old dialog back for people who prefer it (remembered per browser) |
| Empty search box = nothing | Shows **Frequently used** parts (by `usage_count`) |
| Same part could be added twice by accident | Result rows show "Already in list: Replace ×1" |
| Big vehicle form always on top | When complete it collapses to a one-line summary (plate · type · year · chassis) with **Edit details**; new drafts open it automatically |
| "Save header" blocked saving until every field was filled | Header **autosaves** (1.2 s after typing, Ctrl+S saves now, warning before leaving with unsaved edits). A half-filled draft is fine |
| Finalize = one click | **Finalize dialog**: counts (replace / repair / salvage), vehicle line, and a list of any missing required details with a **Fix details** button. The server re-checks completeness |
| – | Step indicator: Details → Parts → Finalize |

## Bugs fixed on the way
- Text such as `// Inside ReportForm.tsx, find the manual part addition section:` was **printed on screen** (inside "Add manually" and inside the part-details dialog). Removed.
- **Ctrl+Z while typing in a header field undid the last added part.** It now only undoes parts from the page or the search box.
- A custom part typed in only one language showed a **blank name** in the list (empty string beat the other language). Names are now trimmed and empty languages dropped, on both client and server.
- Drag handle and remove button were hover-only → invisible on touch screens. Remove is always visible on touch; the drag handle is hidden there (touch reorder comes in Phase 3).

## Server
- `actions/items.ts` and `actions/reports.ts` (`saveReportHeader`, `finalizeReport`, `reopenReport`) now **return** `{ok,error}` instead of throwing, so messages survive `next start`. `ReportForm` unwraps them.
- `saveReportHeader` accepts partial data (`draftHeaderSchema` in `lib/zod.ts`); `finalizeReport` checks the required fields (`missingHeaderFields`) and gives a readable message.
- New `listTopParts()` + `GET /api/parts/search?top=1`.

## Not changed yet (Phase 3 / 4)
- Phone layout (tabs, bottom bar, touch drag-reorder), nav on small screens, card tables.
- Admin parts actions, `createDraftReport`, `voidReport` still throw (generic message in production mode).
- `/reports/new` still creates the draft on open, so an abandoned "New report" leaves an empty draft.

## Test checklist
- [ ] `npm run typecheck`
- [ ] New report → header opens; fill required fields → "Done" enables → summary line appears; Edit details reopens it
- [ ] Type in a header field, wait: "Saved ✓" appears; refresh → values are still there (even with some fields empty)
- [ ] Search "bumper": click **+ Replace · New**, **Used**, **Repair** – items appear instantly; list shows New/Used chip; add the same part again → "Already in list"
- [ ] Enter / Ctrl+Enter / Shift+Enter in the search box
- [ ] Empty search box shows "Frequently used" (needs finalized reports to have usage counts)
- [ ] Ctrl+Z in the Plate field edits the text; Ctrl+Z in the search box undoes a part
- [ ] Finalize with a missing field → dialog lists it → Fix details; complete → Finalize works and opens the preview
- [ ] Add manual part in English only → name shows in list
- [ ] `next start`: an error (e.g. finalize an empty report) shows a readable toast, not a generic one
