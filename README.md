# ADO Missing Acceptance Criteria → Email

Playwright automation that finds **User Stories missing Acceptance Criteria** in an
Azure DevOps sprint and emails the report (to Sai & Sunil) via Microsoft 365.

## How it works

1. **Playwright** drives the run and calls the **Azure DevOps REST API** (reliable — no UI scraping).
2. Resolves `Sprint 01` → its iteration path.
3. WIQL query: all `User Story` work items in that iteration.
4. Reads the `Microsoft.VSTS.Common.AcceptanceCriteria` field and keeps the empty ones.
5. Builds an HTML table and sends it via **Gmail SMTP** (nodemailer + App Password).

```
src/
  config.js   env + validation
  ado.js      Playwright request context → ADO REST (resolve sprint, WIQL, batch fetch)
  email.js    Gmail SMTP (nodemailer) + HTML builder
  index.js    orchestrator (supports --dry-run)
```

## Setup

```powershell
npm install
npx playwright install chromium   # only needed if you later switch to UI driving
Copy-Item .env.example .env       # then fill in .env
```

Fill `.env`:
- **ADO_PAT** — https://dev.azure.com/206243/_usersSettings/tokens (scope: *Work Items → Read*).
- **GMAIL_USER / GMAIL_APP_PASSWORD** — your Gmail + a 16-char App Password from
  https://myaccount.google.com/apppasswords (requires 2-Step Verification).
- **MAIL_TO** — Sai's and Sunil's email addresses (comma-separated).

## Run

```powershell
npm run dry-run   # finds stories, writes out/email-preview.html, does NOT send
npm start         # finds stories and emails the report
```

## Scheduling (run every sprint / daily)

Use Windows Task Scheduler to run `npm start` on a schedule, e.g. daily at 9am:

```powershell
schtasks /create /tn "ADO-AC-Check" /tr "cmd /c cd /d \"%CD%\" && npm start" /sc daily /st 09:00
```

## Notes

- WIQL is unreliable at matching empty rich-text fields, so emptiness is checked in code
  (`isEmptyHtml`) after fetching the field — more accurate than `= ''` in the query.
- To switch from API to real browser login (no PAT), drive the UI with Playwright in `ado.js`
  and reuse the authenticated session — slower and more fragile, kept as a fallback only.
