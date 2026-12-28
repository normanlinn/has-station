# Report submission

How weekly WWH, weekly DA and monthly Rechargeable Hours (RH) reports are sent to Finance. This started as a LAX/MU pilot and now runs for every station account except HQ. Code: `migration-runtime/has/server/muReportSubmission.js`; tests: `test/mu-submission-pilot.test.js`.

## Current rules

- Sending is immediate. There is no countdown (`delayMs` is 0; tests still set a delay to check cancelling).
- WWH is sent per week and RH per month. DA is sent when every date in the week is confirmed.
- Missing fields do not block sending.
- A sent report can be withdrawn by unchecking it, until Finance has reviewed it. After review its submission is locked.
- Report contents stay editable. A saved edit cancels anything still waiting to be sent and clears the DA dates of weeks that were not sent.
- When Finance requests a revision, sending again creates a new version. Archived versions and files never change.
- Access follows the selected account and the WWH, DA and RH permissions. By default Business Managers and above have them; Agents, Leads and Supervisors do not. LAX/OPS and LAX/CBS have no DA and no RH submission of their own.

## The web page

The report page has a Submission dashboard with send buttons for each week's WWH and DA and the month's RH, sent and revision status, and attachments. On screens up to 760px wide it opens from the Submission tab. The same buttons appear beside each WWH week and DA date, and as Monthly Submit on the RH page. LAX/OPS and LAX/CBS send RH separately for each account. These controls were removed between 2026-11-25 and 2026-12-04 and restored on 2026-12-24.

The Finance portal (`/finance` and `/finance-api`) was retired on 2026-11-25 and still returns 404. Sent reports are stored, but no page lets Finance open, review or return them. Keep emailing reports, as the dashboard says, until that is settled.

## Storage and recovery

Each account has its own tables: `<account>_submission_marks` (DA dates), `_jobs` (one per report and period), `_events` (append-only log), `_settings` and `_confirmations`. LAX/MU uses the prefix `mu`.

Jobs survive a restart. Archiving the Finance version and finishing the job share one SQLite transaction, so a restart cannot send twice. A failed export or a report that changed during export is retried after 5 seconds. Every action carries a revision number, so two people cannot overwrite each other.
