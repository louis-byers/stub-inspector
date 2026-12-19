# Threat model

Status: Phase 0 draft. Covers the design in [DESIGN.md](DESIGN.md).

## What we protect

1. Users' pay data and identity.
2. The owner's AWS bill.
3. The honesty of findings, letters and public totals.
4. Private access during testing.

## Who we expect

- Anyone on the internet, including automated scanners.
- A curious or hostile person with a valid tester key.
- Someone who tampers with their own browser and requests.
- A compromised dependency or a malicious pull request.

**Out of scope:** malware or an administrator on the user's own device, and AWS itself being compromised.

## Summary

| Threat | Main defence | Remaining risk |
| --- | --- | --- |
| T1 Cost attack | Fixed-price edge, low concurrency, daily model budget, kill switch | Service can be knocked offline cheaply |
| T2 Stats poisoning | Server-side counting, caps, throttles | Totals are approximate |
| T3 Leaks through logs | Bodies never logged; most logs off | Harder to investigate attacks |
| T4 XSS from PDF text | React escaping, strict CSP, no HTML rendering | Bug in pdf.js |
| T5 Prompt injection | Model can only propose; code validates | Odd or unhelpful suggestions |
| T6 Personal details in chat | Browser check, Guardrails, nothing stored | Unusual details can slip through |
| T7 Key leak or brute force | 256-bit keys, hashes only, revocation | A leaked key works until revoked |
| T8 Bypassing CloudFront | Disabled default endpoint, origin secret | Direct requests still reach API Gateway |
| T9 Supply chain and repo | No AWS credentials in CI, pinned dependencies | A malicious package reaching the site build |
| T10 Data left in the browser | Memory by default, short expiry | Shared computers |
| T11 Misleading output | Deterministic maths, "needs review", caps on claims | A user relies on a wrong finding |

## T1. Cost attacks

**Attack:** flood the site or API, or use the assistant to burn model spend.

**Defences**
- CloudFront's flat-rate plan has no overage charges, and blocked requests don't count toward its allowance.
- WAF limits requests per IP. Route throttles and reserved concurrency cap the total from many IPs.
- A daily model budget is reserved before each call.
- A request-count alarm triggers the kill switch in about 30 minutes, and then the edge answers without reaching API Gateway.

**Remaining risk**
- An attacker can trigger the kill switch or use up the daily budget on purpose. We accept losing availability to protect the bill. The static site, parsing and workbook keep working.
- AWS's documentation doesn't say whether throttled HTTP API requests are billed. [COST.md](COST.md) assumes they are.

**Tests:** budget reservation under concurrent calls; kill-switch drill before launch; CI check that every route has a throttle and every function has reserved concurrency.

## T2. Stats poisoning

**Attack:** submit invented stubs to distort public totals, or infer one person's result from them.

**Defences**
- There is no endpoint for writing stats. The analyze Lambda counts after running the real checks.
- Dollar contributions are capped per run, and schema limits reject absurd values.
- Only finished months are published, with small-count suppression. Totals use published cells only.
- Test data is cleared at launch.

**Remaining risk:** a patient attacker can still submit plausible fakes, and repeat uploads count again. The opt-out flag comes from the client. The stats page says the figures are approximate and unverified.

**Tests:** caps, suppression boundaries (4, 5, 6), and that a hidden cell can't be derived from the totals.

## T3. Leaks through logs

**Defences**
- One shared logger accepts only a fixed set of typed fields, with no free-text field. Lint bans `console` in handlers.
- Uncaught errors are reduced to an error class. Validation errors never include the rejected value.
- API Gateway, CloudFront, WAF-sample and Bedrock invocation logs are off. The deploy script checks the Bedrock setting each time.
- Guardrail traces, which contain unmasked text, are never requested.
- Lambda function timeouts and crashes are tested, because platform error output bypasses our logger.

**Tests:** send a marker string through every field and failure path, then assert that it never appears in captured output.

## T4. XSS from PDF text

**Attack:** a crafted PDF contains markup or script that runs when displayed.

**Defences**
- Extracted text is rendered only as React text. Lint bans `dangerouslySetInnerHTML` and other HTML sinks.
- The CSP allows scripts from our own origin only, with no inline script or `eval`.
- pdf.js runs in a worker, for text extraction only. Pages are never rendered, and PDF scripting isn't loaded.
- File size, page count and text length are limited.
- In the workbook, user and PDF text is written as plain strings, so a value starting with `=` can't become a formula. The letter library escapes XML.

**Tests:** fixture PDFs with markup, formula-like text and very long strings; an end-to-end test that the CSP blocks an injected inline script.

## T5. Prompt injection

**Through pay-code text:** raw descriptions are never sent. The server accepts only canonical codes, so this path is closed ([ADR 0006](adr/0006-canonical-pay-codes.md)).

**Through assistant messages and conversation history:** the user controls both, including the "assistant" turns they send back.

**Defences**
- The model has no access to data or actions beyond the request. The worst case affects only the attacker's own session.
- Output must be an allowed tool call and pass validation. Numbers must be quotes from the user's text.
- Nothing applies until the user accepts it. The engine, not the model, produces findings.
- Guardrails' prompt-attack filter runs on all user messages, and limits apply to the whole history.

**Remaining risk:** someone could coax an odd sentence from the assistant and screenshot it. Free text is limited to one short question with no figures, which is then checked again.

**Tests:** unknown tools, extra fields, invented numbers, IDs that don't exist, forged history, refusals, and a set of injection prompts.

## T6. Personal details typed into the assistant

**Defences:** a notice before the first message; a browser check for emails, phone numbers, ID-like numbers and "my name is" phrasing; Guardrails masking before the model call; nothing stored or logged.

**Remaining risk:** pattern checks miss some details, especially names and workplace stories. The guardrail service itself receives the unmasked text. [PRIVACY.md](PRIVACY.md) says the checks aren't perfect.

**Tests:** a synthetic list of personal details that must be caught, and one of ordinary pay messages that must not be (dates, rates, hours).

## T7. Access-key leakage and brute force

**Defences**
- Secrets are 256 random bits, so guessing isn't feasible even without rate limits. WAF limits attempts mainly to reduce noise.
- Only salted hashes are stored. Plain keys exist in a git-ignored file on the owner's machine and with each tester.
- The cookie is `HttpOnly`, `Secure` and `SameSite=Strict`, so page scripts and other sites can't use it.
- Keys are sent in a header, never in a URL, so they don't end up in history or referrers.
- Keys are per tester, and revocation takes effect within five minutes.

**Remaining risk**
- A leaked key works until someone notices. With no IP logs, misuse shows up only in total counts.
- CloudFront Functions has no constant-time comparison. Comparing hashes of random secrets leaks nothing useful.

**Tests:** wrong, missing, malformed and revoked keys; a client-supplied `x-tester-key` or `x-origin-verify` is overwritten.

## T8. Reaching the API directly

**Defences**
- The default `execute-api` endpoint is disabled.
- The authorizer checks the origin secret in private mode, and every handler checks it in all modes.
- Throttles and reserved concurrency apply however a request arrives.

**Remaining risk:** someone who finds the API hostname can send requests that skip WAF. They are rejected, but use up throttle capacity. This affects availability, and cost stays within the [COST.md](COST.md) limits. Mutual TLS between CloudFront and the API would close the gap, but isn't in the Free plan.

**Tests:** after each deploy, a smoke test confirms that the default endpoint and the direct hostname both refuse requests.

## T9. Supply chain and repository

**Defences**
- CI has no AWS credentials. Workflows use read-only tokens and actions pinned by commit.
- Lockfile installs with install scripts disabled, Dependabot, and few runtime dependencies.
- The CSP's `connect-src 'self'` limits where a malicious package could send data.
- Pre-commit and CI checks block PDFs outside `fixtures/`, secrets, and `docs/PROPOSAL.md`.

**Remaining risk:** a compromised build dependency runs on the owner's machine, which has AWS credentials during a deploy. The dev container has no access to the host's AWS credentials, so packages run during development can't read them. Short-lived credentials limit the damage.

## T10. Data left in the browser

**Defences:** memory-only by default, expiry checked before rendering, a visible delete button, and name fields that are never stored.

**Remaining risk:** expired data can remain on disk if the user never returns. Downloads and browser extensions are outside our control.

**Tests:** expiry with a fake clock, multiple tabs, delete-all, and no flash of expired data on load.

## T11. Misleading output

**Defences:** the user confirms parsed values and the base rate; unclear checks never show dollars; overpayments are netted; the letter asks for a review and makes no legal claim; unknown PDF layouts are rejected.

**Remaining risk:** a wrong rule profile gives wrong findings to everyone. Profile changes need review and tests with hand-worked examples.
