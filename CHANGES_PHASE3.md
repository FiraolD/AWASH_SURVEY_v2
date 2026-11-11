# Phase 3 – Phones & tablets

**Apply Phases 1 and 2 first** (these files build on them). Unzip into the project root; `phase3.diff` shows every change.
Nothing in the database, routes or server actions changed – this phase is layout and interaction only.

## What changes
| Area | Phones / tablets (below `lg`) | Desktop |
|---|---|---|
| **Report editor** | Three tabs – **Details · Add parts · List (n)**. A red "!" on Details while required fields are missing. "Done" jumps to Add parts; "Fix details" in the finalize dialog jumps to Details. A **sticky bottom bar** shows Replace/Repair counts, save status, **Preview** and **Finalize →** | unchanged two-column layout |
| **Reordering** | ▲ ▼ buttons on every row on touch devices (HTML5 drag & drop doesn't work on touch). Drag handle stays for mouse | drag & drop as before |
| **Navigation** | Bottom tab bar (Reports · Parts · Users · Audit, by role) with safe-area padding. Hidden inside the report editor, which has its own bar | pill nav in the header as before |
| **Reports list** | One **card per report** (plate, coverage, status, chassis, date, branch, surveyor); the whole card is the link | table |
| **Filters** | Collapsed behind a **Filters (n)** button; filters apply by themselves ~0.4 s after you stop typing (Enter applies immediately, no history spam, "Searching…" indicator); "Clear filters" only when something is set. The Search button is gone on every screen size | same live behaviour |
| **Dialogs** | Open as a **bottom sheet** (full width, scrolls, respects the iPhone home bar) | centred modal |
| **Toasts** | Sit above the bottom bars | bottom-right |
| **Preview page** | The A4 sheet scales down to fit the screen (printing / PDF unaffected) | unchanged |
| **Admin tables** (parts, users, audit) | Scroll sideways instead of being clipped | unchanged |
| **Header form** | One column on very narrow phones (< 420 px) | – |
| **Part names in the list** | Wrap instead of being cut off | – |

Also: `viewport-fit=cover` + theme colour in the root layout (needed for the safe-area padding on notched phones).

## Test checklist (use browser devtools device mode: iPhone 12 / 390 px, then iPad 820 px)
- [ ] Open a draft: tabs appear; switching tabs shows one panel at a time; bottom bar stays visible
- [ ] Fill the last required field → "Done" → lands on *Add parts*; add a few parts; List tab badge counts up
- [ ] ▲/▼ reorder works in List (needs a touch device or devtools touch emulation); desktop still drags
- [ ] Finalize with a missing field → dialog (bottom sheet) → *Fix details* → Details tab
- [ ] `/reports`: cards below 768 px, table at 768 px+; Filters button toggles; typing a plate filters after a pause
- [ ] Bottom tab bar visible on Reports / Parts / Users / Audit, hidden inside a report
- [ ] Preview page fits the screen; Ctrl+P / PDF still full size
- [ ] Desktop (≥ 1024 px) looks and works exactly as after Phase 2

## Still to do (Phase 4)
Audit log in plain sentences, users/parts tables as cards, admin actions returning errors (parts, void), and the empty-draft-on-open behaviour.
