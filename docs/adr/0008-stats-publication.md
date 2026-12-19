# 0008: Publish finished months only, and count runs

Status: accepted, 2026-12-19. **Needs the owner's decision, because it adds a counter.**

## Context

The proposal hides any cell below five. Two gaps remain:

- One person who uploads five stubs passes the threshold alone.
- Anyone watching live totals can see how much one check added.

## Decision

- Store `contributingRuns` for each month, and hide months with fewer than five.
- Publish only finished months.
- Add up totals from published cells only.

## Is the new counter allowed?

Requirement 2 permits only aggregates and lists them. A monthly run count is an aggregate and identifies nobody, but it isn't on the list. If the owner declines, we hide months with fewer than 20 stubs, which is a weaker protection.

## Consequences

- Stats appear up to a month late, and nothing shows until the first full month after launch.
- One person can still run five checks. Preventing that would need an identifier, which requirement 2 rules out.
