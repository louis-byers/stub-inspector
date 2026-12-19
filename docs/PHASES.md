# Phases and milestones

Status: approved by the owner, 2026-12-19.

## Rules for every milestone

- One milestone per pull request. Stop at the end and wait for approval.
- Target about 500 lines of meaningful code, **Terraform included**. Only tests, comments and imports are left out. If a milestone is heading well past that, stop and propose a split.
- Start by reading [DEVIATIONS.md](DEVIATIONS.md). The pull request lists the entries that affected it, and adds new entries to the end of the log before review.
- Start with a short plan in the form "step → verify: check", and state any assumptions. For a bug, write the failing test first.
- Update the docs and `.gitignore` in the same pull request. `docs/PROPOSAL.md` always stays ignored.
- Until Phase 2, nothing is reachable without a tester key.
- No endpoint is deployed without its throttle, reserved concurrency and alarms.
- Unit tests carry the business logic: many ordinary and edge cases, with data layers mocked. Integration tests cover the main path and prove that instructions to outside systems are correct.
- Follow the [coding conventions](DESIGN.md#12-coding-conventions).

**Order.** The proposal drafts eight Phase 1 steps. This plan keeps their order but splits them into 18 to fit the size target ([ADR 0009](adr/0009-milestone-split.md)).

### Size estimates and relevant deviations

Line counts are rough guesses made before any code exists. The last column lists the log entries each milestone must take into account, along with any added later.

| Milestone | Estimated lines | Deviations |
| --- | --- | --- |
| 1.1 Static site and gate | 550 | 8, 12, 13, 17, 18, 22 |
| 1.2 API foundation | 450 | 7, 8, 21, 22, 24 |
| 1.3 Safeguards and fixtures | 450 | 13 |
| 1.4 PDF parsing | 500 | 1 |
| 1.5 Review and redaction | 500 | 1 |
| 1.6 Rate checks | 450 | 11, 20 |
| 1.7 Remaining checks, findings page | 500 | 11 |
| 1.8 Corrections and totals | 400 | 11 |
| 1.9 Assumption cards | 400 | 16 |
| 1.10 Overtime | 500 | 16, 20 |
| 1.11 Workbook | 500 | 9 |
| 1.12 Analyze API and totals | 450 | 1, 3 |
| 1.13 Kill switch | 300 | 2, 18, 19 |
| 1.14 Template letter | 450 | 4, 9 |
| 1.15 Model-drafted letter | 400 | 4, 19 |
| 1.16 Assistant API | 550 | 1, 4, 16, 19 |
| 1.17 Assistant page | 400 | 16 |
| 1.18 Browser storage | 350 | 10 |
| 2.1 Launch readiness | 350 | 3, 5, 10 |
| 2.2 Open up | 100 | 5, 18 |
| 3.1 README and licence | Docs only | 13 |

## Owner tasks

- Done: domain, alert email and $20 ceiling chosen. The domain and email are kept out of the repository.
- **Raise the Lambda concurrency quota.** It is 10, and reserved concurrency needs at least 111. Request 1,000. Milestone 1.2 can't be deployed until this is approved; 1.1 can.
- Add the DNS records that point the site's subdomain at Route 53.
- Set up short-lived credentials for deploying. Deploys run on the host, because the dev container no longer has access to AWS credentials.
- Request Bedrock access to Claude Haiku 5.5, if the account needs it.

## Phase 1: private release

### 1.1 Static site behind the access gate

**Scope:** monorepo with strict TypeScript; placeholder React page; Terraform state bootstrap; S3, CloudFront, WAF and site domain; gate function and page; key create and revoke scripts; `make deploy`; budget emails; basic CI. There is no API yet, so the gated site is the only thing deployed.

**Accepted when**
- Without a key, every page shows the gate. With a key, the placeholder page loads.
- After its hash is removed and the site redeployed, a key stops working.
- The S3 bucket refuses direct requests. Security headers and `noindex` are present.

**Tests**
- Unit: gate function with valid, wrong, missing, malformed and revoked keys, and with forged headers.
- Integration: post-deploy smoke script, run from the owner's machine.

**.gitignore:** `node_modules/`, `dist/`, `coverage/`, `*.tsbuildinfo`, `.env*`, `.terraform/`, `*.tfstate*`, `*.tfplan`, `*.tfvars` (except examples), tester key and hash files, the generated edge function. `.terraform.lock.hcl` is committed.

### 1.2 API foundation

**Needs the Lambda quota increase before it can be deployed.**

**Scope:** HTTP API on its own domain; disabled default endpoint; authorizer; shared origin check and logger; throttles, reserved concurrency and alarms. A temporary `GET /api/health` route exercises the path.

**Accepted when**
- Without a key, every API path returns 401. With one, the health check works.
- A revoked key is refused at the API within five minutes of the deploy.
- The default endpoint and the direct API hostname both refuse requests.

**Tests**
- Unit: authorizer and origin check with a mocked key store; logger drops anything outside its typed fields.
- Integration: smoke script proves the real SSM lookup works; CI check that every route has a throttle and every function has reserved concurrency.

**.gitignore:** Lambda bundles.

### 1.3 Repository safeguards and synthetic fixtures

**Scope:** secret scanning, pre-commit checks, Dependabot, CODEOWNERS, `tflint` and a Terraform security scanner; a script that generates synthetic paystub PDFs. The owner turns on branch protection.

**Accepted when**
- A PDF outside `fixtures/`, a fake secret, or `docs/PROPOSAL.md` is blocked locally and in CI.
- Fixtures cover two-page stubs, repeated headers, tables that cross a page break, missing rate or hours, split lines, corrections, and hostile text.
- All fixture figures are invented, and the script produces the same files each time.

**Tests:** generator output is stable; each block rule has a test case.

**.gitignore:** `*.pdf` with an exception for `fixtures/`; scanner reports.

### 1.4 PDF parsing

**Scope:** pdf.js text extraction in a worker; layout detection; rows rebuilt across pages; canonical code mapping; stub totals.

**Accepted when** every fixture parses to its known answer, and an unknown layout gives a clear error, never partial data.

**Tests:** fixture tests for page breaks, repeated headers, missing columns, split lines, negative amounts, YTD-only lines and oversized files.

### 1.5 Review table and redaction

**Scope:** upload; editable review table; classifying unknown codes; redactor that builds requests from allowlisted fields; landing notice.

**Accepted when**
- A user can fix any misread value with keyboard alone.
- The redacted output contains no text from the PDF.

**Tests:** personal markers planted in fixtures never appear in redacted output; markup in PDFs is displayed as text.

**.gitignore:** `playwright-report/`, `test-results/`.

### 1.6 Rules engine: rate checks

**Still needs answers to Q5 and Q6.** Any missing answer becomes `UNCONFIRMED`, and the check returns "needs review".

**Scope:** profile format; assumptions; base-rate confirmation; checks 1, 2, 3 and 6.

**Accepted when** findings match hand-worked examples, and the same input always gives identical output.

**Tests:** every check at, just inside and just outside tolerance; rate changes mid-period; missing columns; overpayments; no double counting between checks.

### 1.7 Rules engine: remaining checks and findings page

**Scope:** checks 5, 7 and 8; special cases; findings page with dismiss. Checks run in the browser until milestone 1.12.

**Accepted when** each special case in RULES.md section 6 produces no false finding, and unclear checks show no dollar figure.

**Tests:** each special case; YTD across a new year; gaps between stubs.

### 1.8 Rules engine: corrections and totals

**Scope:** check 9; matching; netting; totals.

**Accepted when** totals match hand-worked examples, ambiguous corrections stay unmatched, and net overpayments are shown.

**Tests:** exact, partial, ambiguous, reversed, outside and excess-recovery cases. A randomised test confirms that totals always add up.

### 1.9 Assumption cards

**Scope:** manual cards for every assumption type except shifts; assigning corrections; re-running checks after a change.

**Accepted when** every card can be added, edited and removed by keyboard, and contradictory cards are refused with an explanation.

**Tests:** each card type; contradictions; findings update after a change.

### 1.10 Overtime

**Still needs answers to Q8, Q10, Q11 and Q12.** Without them, this ships the statutory check and leaves contract premiums as "needs review".

**Scope:** check 4; workweeks; shift cards; implied hours; weeks that span two stubs.

**Accepted when** no overtime dollar figure appears without confirmed rules and enough shift detail.

**Tests:** 40-hour and 8-and-80 examples; weighted average; incomplete weeks; missing hours.

### 1.11 Workbook

**Scope:** the eight sheets with live formulas.

**Accepted when**
- It opens without warnings in Excel and LibreOffice, and recalculated values match the engine.
- Text beginning with `=` stays text.

**Tests:** formulas recalculated in LibreOffice and compared with engine results; manual check in Excel.

**.gitignore:** generated `*.xlsx` and `*.docx`.

### 1.12 Analyze API and totals

**Scope:** `/api/analyze`; `aggregates` table; opt-out. Removes `/api/health`.

**Accepted when** server findings equal browser findings for every fixture, and unknown fields and oversized requests are rejected.

**Tests**
- Unit, with a mocked table: schema edge cases; counting, caps and opt-out; a counting failure doesn't affect the user; log-leak marker test.
- Integration, against a local DynamoDB: the counter update changes exactly the intended attributes.

### 1.13 Kill switch

**Scope:** kill-switch Lambda; edge pause; request alarm and budget triggers; restore command. Ships before any model call exists.

**Accepted when** a drill pauses the API while the static site stays up, and one command restores it.

**Tests**
- Unit: trigger handling with mocked AWS clients; repeated triggers are harmless.
- Integration: the drill, run from the owner's machine.

### 1.14 Template letter

**Scope:** `/api/letter` with the template only; the two required questions; editing; copy and .docx download with names filled in the browser.

**Accepted when** the letter asks only for the net amount, acknowledges corrections and overpayments, and can't be created while corrections are unmatched.

**Tests:** letters for shortfall only, partly corrected, fully corrected and net overpaid; identity fields never appear in a request.

### 1.15 Model-drafted letter (optional)

Built only if the owner prefers sample model drafts to the template. Samples use synthetic data.

**Scope:** model client, calling Bedrock through a tagged application inference profile so that its cost reaches the budget alerts; daily budget table; placeholder validation; fallback.

**Accepted when** any bad draft, timeout, refusal or exhausted budget returns the template, with no error shown.

**Tests**
- Unit, with a mocked model: digits, number words, unknown or missing placeholders, refusals and timeouts.
- Integration: concurrent budget reservations against a local DynamoDB; one real Bedrock call with synthetic data, run from the owner's machine because CI has no credentials.

*If this is skipped, the model client and budget move to 1.16.*

### 1.16 Assistant API

**Scope:** `/api/assistant`; tool schemas; quote parsing; Guardrails; limits; deploy checks for Bedrock settings.

**Accepted when** only allowed, validated actions are returned, and limits hold even if the browser is bypassed.

**Tests**
- Unit, with mocked model and guardrail: schema enforcement, limits and refusals; invented numbers; forged history.
- Integration, run from the owner's machine with synthetic messages: injection prompts; personal-detail lists are masked; ordinary dates, rates and hours aren't.

### 1.17 Assistant page

**Scope:** chat panel; notice before the first message; personal-detail check; cards from proposals; manual fallback.

**Accepted when** nothing applies without acceptance, and every task can be finished with the assistant off.

**Tests:** accept, edit and reject flows; blocked messages; unavailable service.

### 1.18 Browser storage

**Scope:** opt-in IndexedDB, expiry, countdown, tab sync, delete-all.

**Accepted when** expired data is never displayed, and delete-all clears every open tab.

**Tests:** fake-clock expiry; load, focus and timer cleanup; two tabs; every store is empty after delete-all.

## Phase 2: public launch

The proposal opens the site first and then does launch readiness. This plan **swaps them**, so the checks finish while the site is still private ([ADR 0009](adr/0009-milestone-split.md)).

### 2.1 Launch readiness (still private)

**Scope:** `/api/stats` and the stats page with suppression; final privacy notice; accessibility pass (WCAG 2.2 AA); kill-switch drill; cost check against real usage; launch checklist.

**Accepted when** each privacy statement has been checked against the running system, the drill passes, and the checklist is signed off by the owner.

**Tests:** suppression limits; hidden cells can't be worked out from totals; automated accessibility checks plus a keyboard and screen-reader pass.

### 2.2 Open up

**Scope:** set `access_mode` to `public`; reset test totals; remove `noindex`; delete tester keys.

**Accepted when** the site works without a key, direct API access is still refused, and totals start at zero.

**Tests:** smoke script in public mode; rehearsed return to private mode.

## Phase 3: project documentation

### 3.1 README, licence and final clean-up

**Scope**
- README: what the tool does and doesn't do, privacy summary, local setup, deployment, how to add a rule profile, and how to report a security problem.
- LICENSE: MIT proposed; owner to confirm.
- Final `.gitignore` review: remove unused entries and confirm the proposal, keys, state and PDFs are still covered.

**Accepted when** someone new can run the tests from the README alone, third-party licences are compatible, and no Background figure appears anywhere in the repository's history.

**Tests:** README commands run in a clean container; a local history scan for private figures.

Until 3.1 the public repository has no licence, so others have no permission to reuse the code. If that matters, the licence can move to 1.1.
