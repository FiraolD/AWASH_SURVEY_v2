# Phase 5 – Void reports, branch management, safer sign-in, sessions

**Apply Phases 1–4 first.** Unzip into the project root; `phase5.diff` shows every change. No database migration in this phase.
Paths for `auth.ts`, `auth.config.ts`, `middleware.ts` and the login page were inferred from your flat uploads – copy by name if yours differ.
(The default-password item was left out, as agreed.)

## 1. Void a finalized report
- Finalized reports now show **Void report** (supervisors and admins only) next to *Reopen for editing*. A reason (3+ characters) is required.
- The report keeps its number and shows a red banner with the reason; list, audit log and filters already understood `void`.
- **Printouts and the PDF carry a large VOID / ተሰርዟል watermark**, so a voided report can't be mistaken for a valid one.
- `voidReport` returns readable errors; only *finalized* reports can be voided (drafts are discarded instead).

## 2. Branch management (`/admin/branches`, admins)
- Replaces the read-only list: **add, edit (English + Amharic) and activate/deactivate**, with user and report counts per branch; cards on phones; new **Branches** entry in the menu.
- The **code is locked once reports use it** (it is printed in report numbers); names can always be edited.
- You cannot deactivate a branch that still has active users, or the last active branch.
- A report whose branch was deactivated later still opens normally.

## 3. Sign-in protection
- **5 failed attempts in 10 minutes lock that account for 5 minutes** (message with the minutes left on the login screen). An admin password reset lifts the lock.
- In production, the lock is persisted in PostgreSQL and shared across app instances; local/preview mock mode uses server memory. Behind a trusted proxy that sends `X-Forwarded-For` it is per account *and* address; on direct LAN access it is per account – so someone could briefly lock a colleague out by guessing; the lock is short for that reason.
- After login you return to the page you were on (`next=`, same-site paths only).

## 4. Sessions
- **Deactivated or deleted users lose access immediately** (before, their token stayed valid until it expired); role and branch changes apply at once to server actions and the layout.
- Password resets, deactivation/reactivation, and authorization-identity changes revoke existing tokens; the user must sign in again.
- Apply migration `0010_session_version.sql` before deploying this session-revocation behavior.
- Sessions now last **12 hours** (`SESSION_HOURS` in `.env`, default 12; before NextAuth's default of 30 days).
- When a session ends mid-work the app says so and **takes the user to sign-in, returning them to where they were** (checked every 2 minutes, when the tab becomes visible, and on any action). Unsaved header edits are autosaved; parts are saved as added.

## 5. Housekeeping
- Empty drafts untouched for 14 days are removed (a few at a time, whenever someone starts a new report).

## New / changed settings
`SESSION_HOURS=12` (optional; must be positive and no more than 720).

## Test checklist
- [ ] `npm run typecheck`
- [ ] Finalized report: as surveyor no *Void*; as supervisor/admin: Void → reason required → red banner, watermark on preview and PDF, shows in audit as "voided the report"
- [ ] Branches: add one, rename one, try to change the code of a branch with reports (blocked), deactivate a branch with users (blocked)
- [ ] Wrong password 5× → lock message; wait or reset the user's password → can sign in again
- [ ] Deactivate a user while they are signed in → within ~2 min their screen says the session ended; their next action is refused
- [ ] Set `SESSION_HOURS=0.01`, sign in, wait: you are sent to sign-in with the "session expired" notice and returned to the page after signing in again
- [ ] Phone: bottom menu shows Branches for admins; branch cards work

## Next: Phase 6
Full **dashboard** (reports by status / branch / week, top parts, surveyor activity, with filters and Excel export) and the **automated tests + build check**.
