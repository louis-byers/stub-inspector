# Deviations log

Append-only. Add an entry at the end of each phase or milestone, and never edit earlier ones. Read this before starting a new milestone.

## Phase 0: design (2026-12-19)

Proposed departures from the proposal. None takes effect until the owner approves Phase 0.

| # | Proposal | Design | Reason | Record |
| --- | --- | --- | --- | --- |
| 1 | API receives pay code descriptions | API receives canonical codes only | Closes a leak and prompt-injection path | [ADR 0006](adr/0006-canonical-pay-codes.md) |
| 2 | AWS Budgets triggers the kill switch | CloudWatch alarm first, Budgets as backstop | Budgets data lags by hours | [ADR 0007](adr/0007-layered-kill-switch.md) |
| 3 | Listed counters only | Adds a count of runs | One person's five stubs would pass a threshold of five | [ADR 0008](adr/0008-stats-publication.md) |
| 4 | Post-check compares the letter's numbers with findings | Model writes no numbers at all | Stronger and simpler to verify | [ADR 0010](adr/0010-model-output-carries-no-numbers.md) |
| 5 | Open the site, then finish launch readiness | Readiness first | Checks finish while still private | [ADR 0009](adr/0009-milestone-split.md) |
| 6 | Eight Phase 1 milestones | Fifteen | About 500 lines per pull request | [ADR 0009](adr/0009-milestone-split.md) |
| 7 | Origin secret lives only in Terraform state | Also in an SSM SecureString | Lambdas must read it | [ADR 0005](adr/0005-access-gate-and-authorizer.md) |
| 8 | Custom domain is optional | Required | Disabling the default API endpoint needs one | [ADR 0005](adr/0005-access-gate-and-authorizer.md) |
| 9 | ExcelJS suggested | write-excel-file | Maintenance and security | [ADR 0002](adr/0002-xlsx-and-docx-libraries.md) |
| 10 | Expired browser data is wiped even if the user never returns | Wiped on next visit | Closed pages can't run code | [ADR 0011](adr/0011-browser-expiry.md) |
| 11 | One-cent tolerance per line | One cent plus an allowance for the printed rate's rounding | Avoids false alarms | RULES.md section 1, Q16 |
| 12 | Single region | us-east-1 also used for the CloudFront certificate and WAF | AWS requirement | DESIGN.md section 1 |

## Phase 0: owner review (2026-12-19)

| # | Change | Reason |
| --- | --- | --- |
| 13 | Employer, contract names and site domain stay out of the repository | Owner decision. The public repository uses "Contract A" and "Contract B" |
| 14 | Monthly ceiling is $20, and the daily model budget drops from $0.50 to $0.15 | Owner decision; the edge plan uses $15 of it |
| 15 | Budget emails at 80%, 90% and 100%, not 50%, 80% and 100% | The edge plan alone passes 50% every month |
| 16 | Shift cards record scheduled and worked hours | Owner's answer to Q7 |

## Phase 0: second owner review (2026-12-19)

| # | Change | Reason |
| --- | --- | --- |
| 17 | CloudFront Free plan instead of Pro | Owner asked for a cheaper option. Saves $15 a month ([ADR 0004](adr/0004-waf-and-cloudfront-plan.md)) |
| 18 | Key hashes and the pause switch live in the edge function, not a KeyValueStore | The Free plan has no KeyValueStore. Departs from the proposal |
| 19 | Reverses 14 and 15 in part: model budget back to $0.50 a day, emails back to 50%, 80% and 100% | The edge plan no longer uses $15 of the $20 ceiling |
| 20 | Contract A chosen; Contract B removed from RULES.md | Owner decision |
| 21 | Lambda concurrency quota must be raised from 10 before milestone 1.1 is deployed | Reserved concurrency is impossible at 10 |

## Phase 0: check against the owner's planning and coding rules (2026-12-19)

| # | Change | Reason |
| --- | --- | --- |
| 22 | Milestone 1.1 is split: 1.1 deploys the gated static site, and 1.2 adds the API and authorizer. Departs from the proposal, which puts both in the first milestone | Terraform counts toward the 500-line target, and the combined milestone was about twice that |
| 23 | Corrections are split from assumption cards, and the kill switch from the analyze API. Phase 1 now has 18 milestones, replacing the 15 in entry 6 | Size target |
| 24 | Removed support for two origin secrets at once, and unneeded Terraform settings | Not requested; simpler |
| 25 | Entry 21 now applies to milestone 1.2, not 1.1 | 1.1 has no Lambda |

## Phase 0: approved (2026-12-19)

The owner approved the Phase 0 design, including the departures above. Work proceeds one milestone at a time, each in its own pull request with a review stop.

## Milestone 1.1: static site behind the access gate (2026-12-19)

Entries 8, 12, 13, 17, 18, 22 and 25 shaped this milestone. Nothing has been deployed yet.

| # | Design | Implementation | Reason |
| --- | --- | --- | --- |
| 26 | The gate page is the only page served without a key | Its script and stylesheet, and `robots.txt`, are open too | The page needs them, and crawlers can't read a gated `robots.txt` |
| 27 | One deploy command | The first deploy also needs `make bootstrap` and `make zone` | The certificate can't be validated until the owner adds the zone's NS records |
| 28 | The deploy script checks account prerequisites and syncs hashes to SSM | Left to 1.2 and later | No Lambda, Bedrock or SSM exists yet |
| 29 | The proposal suggests `infra/envs/prod` | One environment, directly in `infra/` | There is only one |
| 30 | The edge removes the key cookie | It removes all cookies | The app uses no others |
| 31 | About 550 lines of code | About 820, plus 140 of tool and CI configuration | Underestimated, mainly Terraform (377). The owner decides whether to review it as two pull requests |

Open items for later milestones:

- The first deploy must confirm that the Free plan accepts path-specific rate rules (ADR 0004). [DEPLOY.md](DEPLOY.md) gives the fallback.
- 1.2: the gate and the `/api/*` rate rule match the raw path. Check how CloudFront routes paths such as `/x/../api/health` once an API origin exists.
- 2.2: `robots.txt` is a static file that always disallows everything, so it must change at launch. The edge function already drops `noindex` in public mode.

| # | Change | Reason |
| --- | --- | --- |
| 32 | Milestone 1.1 is reviewed as two pull requests: 1.1a, the gate and site, then 1.1b, infrastructure and deployment. One deploy follows the second | Owner decision on entry 31 |
| 33 | Budget alerts count only costs tagged as this project, not the whole account. The tag must be activated once, about a day after the first deploy. From 1.15 (or 1.16 if 1.15 is skipped), model calls must go through a tagged application inference profile, or their cost won't be counted | Owner decision: the AWS account may hold other projects |

Entries 34 to 40 belong to milestone 1.2.

| # | Change | Reason |
| --- | --- | --- |
| 41 | The separate WAF limits for `/api/*` and `/gate/session` are removed, leaving one limit per IP. This closes the first open item above, and must be revisited before launch | The Free plan appears to refuse path rules, which would have stopped the first deploy partway |

## Milestone 1.2: API foundation (2026-12-19)

Entries 7, 8, 18, 21, 22, 24, 25, 28, 31, 33 and 41 shaped this milestone, along with the open item on path matching. Nothing has been deployed yet.

| # | Design | Implementation | Reason |
| --- | --- | --- | --- |
| 34 | Key hashes are synced to SSM after the apply | Before it, once the plan is confirmed | If the apply fails, a revoked key is already refused by the API |
| 35 | Not specified | All key hashes are in one SSM parameter, written by the deploy script and unknown to Terraform | One write adds and revokes together, so nothing can be left behind. Limit: about 24 testers |
| 36 | The edge forwards any path once the key is valid | It answers 404 to encoded characters, backslashes, double slashes and dot segments, in both modes | CloudFront chooses the origin from a tidied path but sends the raw one |
| 37 | Not specified | Withdrawn before review. It made the path rate rules catch odd spellings of `/api/` | Entry 41 removed those rules |
| 38 | Error codes live in `packages/schema` | They are in `services/api` for now | That package doesn't exist yet, and the browser doesn't use the codes yet |
| 39 | Every error uses the DESIGN.md section 4 body | API Gateway's own 401, 403, 404 and 429 don't, and `INTERNAL_ERROR` is a new code | HTTP APIs can't change those bodies |
| 40 | The logger accepts counts | No count field yet | Nothing to count until 1.12 |

Open items for later milestones:

- The first deploy must confirm how CloudFront presents odd paths to the edge function. The smoke script reports it.
- 1.12: the `/api/*` behaviour allows only GET and HEAD. The first POST route must change it to all seven methods.
- Lambda's Node.js 22 runtime is deprecated on 30 May 2027. Move the runtime, CI and `engines` to Node.js 24 together before then.

Added after review:

| # | Design | Implementation | Reason |
| --- | --- | --- | --- |
| 42 | Public mode removes the authorizer | It stays, disconnected from the routes | Terraform would delete it before updating the routes, and API Gateway reportedly refuses that, which would stop the launch partway |
| 43 | Any authorizer failure refuses the request | It throws, and the caller gets API Gateway's own 500, which entry 39 didn't list | API Gateway would remember a refusal for five minutes, locking out a valid key after one SSM error |
| 44 | The edge sets `cache-control` on every response | It keeps the origin's value if there is one | It was weakening the API's `no-store` |

More open items, all for the first deploy:

- Confirm that the disabled default API address answers 404. AWS doesn't document the status. The smoke script expects it.
- Send a short burst of requests and see whether the alarm's `Count` metric includes throttled ones. If not, the alarm can't fire: the one route allows about 900 requests in 15 minutes, and the threshold is 1,500.
- Check whether API Gateway also remembers the authorizer's 500 (entry 43). If it does, shorten the 300-second cache.
