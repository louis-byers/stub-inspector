# 0009: Split Phase 1, and finish readiness before opening

Status: accepted, 2026-12-19. Departs from the proposal's draft phases.

## Decision

- Split the eight draft Phase 1 steps into 18 milestones, in the same order.
- Move WAF, throttles and reserved concurrency to the milestone that first deploys the API (1.2).
- In Phase 2, do launch readiness before switching to public.
- Add Phase 3 for the README and licence, as the owner asked.

## Why

- The owner's planning rules set about 500 lines of meaningful code per pull request, leaving out only comments, imports and tests. Terraform counts.
- Milestone 1.2 deploys an API route, and no endpoint may be deployed without limits.
- The privacy notice, accessibility pass and kill-switch drill should be finished before strangers arrive.

## Consequences

- There are more review stops.
- The gate still ships first. Milestone 1.1 deploys only the gated static site; the API and its authorizer follow in 1.2, so nothing is ever reachable without a key.
- Checks run in the browser from 1.7 until the API arrives in 1.12.
