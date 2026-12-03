# CRM in the CMS

Decided by Sivert on 2026-12-03 («Ja, CRM inni CMS-et», decision log). Until then there was no CRM: the idea form, the contact form and order requests were only sent by e-mail, and only paid orders were stored (`cms_ordrer`). The CRM is built inside the existing CMS (`php/api/cms/`, `/cms/`, the same database, roles, CSRF, audit log and backup). It is the only CRM; no separate system, no new login.

Status: **specified, not built.** Implementation is phase 3 of [Designporten Studio](design/studio.md); file-by-file plan, migrations and tests in the project files at `studio/plan.md`.

## Flow

Enquiry (Print or Studio form) → validated on the server → stored in the CRM in one transaction → receipt to the visitor → e-mail to Designporten → dialogue → offer/agreement → (later) customer project and customer portal.

- The receipt is shown **only after the enquiry is stored**. A failed e-mail does not undo the enquiry; it is marked «not notified» in the CRM with «Send varsel igjen».
- **Repeated submission:** each form gets a random key when it opens; the same key twice gives the same enquiry and the same reference.
- **Spam and abuse:** the existing honeypot, rate limits (proposal: 5 per IP per 10 min, 3 per e-mail per hour), server-side validation. Logs contain no more personal data than needed.
- Without a CMS database (the Node build, or the CMS switched off) the forms behave exactly as before: e-mail only.
- Attachments stay e-mail only for now (up to 8 files / 18 MB); the CRM keeps their names.

## Data

| Table (proposed) | Holds |
|---|---|
| `cms_kontakter` | One row per customer, keyed by the e-mail trimmed and lower-cased (the same rule as `dp_medlemmer`): name, phone, private/business, company, org. no. A new enquiry from a known address joins that customer; name and phone are not overwritten automatically. |
| `cms_henvendelser` | Reference, customer, area `print | studio`, source (idea form, contact, order request, Studio contact), project category, status, assigned to, subject, message, the rest of the form, attachment names, idempotency key, notified, timestamps. |
| `cms_henvendelse_logg` | Notes, status changes and e-mails per enquiry, with who and when. |

All additive CMS migrations (new tables only). Orders (`cms_ordrer`) and members are linked by e-mail lookup, not copied. The CMS reads the member through the account module's contract (`_grensesnitt.php`, a new read-only lookup by e-mail, contract version 3), never the `dp_*` tables directly.

## Statuses

`ny` → `i_dialog` → `tilbud_sendt` → `avtale` → `avsluttet`, plus `tapt` and `spam` (default chosen 2026-12-03; can be changed without a migration).

## Access

Only the CMS administrator sees enquiries and customers (Sivert, 2026-12-03: he is the only operator). Editors and agents do not get the `crm` right by default. Export and anonymisation are administrator actions and are logged.

## Privacy

Proposal, not decided: enquiries are kept 3 years after the last activity, then anonymised (personal fields blanked, history kept). The privacy page is updated before the CRM goes live.

## Not in scope yet

Customer portal in «Min konto» (a member's own enquiries and customer projects), internal project management (tasks, progress, documents), offers and contracts as documents, private file storage for attachments. Each needs Sivert's go.
