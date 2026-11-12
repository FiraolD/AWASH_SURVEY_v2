# Phase 4 – Audit log, admin screens, drafts, sign-in

**Apply Phases 1–3 first.** Unzip into the project root; `phase4.diff` shows every change.
Paths were inferred from your flat uploads (notably `change-password/page.tsx`, `custom-parts/page.tsx`, `src/messages/*.json`) – copy by name if yours differ.

## 1. Run this migration first: `db/migrations/0005_audit_redact.sql`
While reading the audit trigger I found that for **UPDATE on `users` the `changes` column stored the complete old and new
rows, including `password_hash`**. They were visible in the audit screen's "full record" view and in any DB export.
The migration (a) stops that, (b) **scrubs the hashes already stored**, and (c) logs password resets even when no other
column changed. Run `npm run db:migrate` (or the console's Migrations panel) – then consider rotating any
passwords you are not comfortable having been in the log.

## 2. Audit log (`/admin/audit`)
| Before | Now |
|---|---|
| `report_items  6d3e2d09…` / "Updated (8)" | **Sentences** in the page's language: *“added “Front bumper” (Replace list)”*, *“finalized the report”*, *“moved … from Replace to Repair”*, *“reset the password of …”*, *“User … signed in”* |
| No way to reach the report | Report number chip **links to the report** (when it still exists) |
| Filter by entity table names | Friendly entity names + a **Report no.** filter (shows everything that happened to one report, including its parts) |
| Raw field names / values | Labels and values translated (Condition: New → Used, Status: Draft → Finalized, dates `dd/MM/yyyy`) |
| Table that overflowed on phones | Responsive rows (same markup on phone and desktop) |
Technical details (entity, id, raw JSON) are one click away under **Details**.

## 3. Admin screens
- **Parts catalogue:** switch instead of a power icon; cards on phones; fully translated; errors now readable in production. A banner links to manual parts when some are waiting.
- **Manual parts (`/admin/custom-parts`):** was a read-only list. Now each row has editable English + Amharic fields and **Add to catalogue** (both languages required, duplicates refused). Parts already in the catalogue no longer appear. Supervisors can use it too.
- **Users:** cards on phones; dates in the common format; page title translated.

## 4. Drafts
- Opening **New report** now **reuses your untouched empty draft** instead of creating another blank one every time.
- **Discard draft** button in the editor (with confirmation) deletes a draft and its parts; finalized reports can still only be voided.

## 5. Sign-in & password
- Login screen fully translated ("Username", placeholder, "Signing in…", show/hide password); the error now says *username* (it said email).
- Change-password page: translated, strength meter, show/hide, **8-character minimum**, refuses the default password; the server enforces the same rules and attributes the change to the user in the audit log (it used to appear as "System").

## Test checklist
- [ ] `npm run db:migrate` runs 0005 without error; afterwards `select count(*) from audit_log where changes::text like '%password_hash%'` returns 0
- [ ] `/en/admin/audit` and `/am/admin/audit` read as sentences; click a report chip; filter by a report number
- [ ] Reset a user's password → audit shows *"reset the password of …"*
- [ ] Parts: toggle the switch; edit a part; on a phone the cards show
- [ ] Type a manual part as a surveyor, finalize, then promote it from `/admin/custom-parts`; it disappears from the list and is searchable
- [ ] New report twice in a row → same empty draft; **Discard draft** removes it
- [ ] First login with the default password: strength bar, mismatch/short/default errors are readable (try under `next start`)
- [ ] `npm run typecheck`

## Left for later
`voidReport` (no screen calls it yet) still throws, and there is no screen to void a finalized report or to edit branches.
