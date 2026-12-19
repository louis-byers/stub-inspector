# 0006: Send canonical pay codes, not descriptions

Status: accepted, 2026-12-19. Departs from the proposal.

## Context

The proposal's API schema includes pay code descriptions. These are text taken from a PDF.

## Decision

The browser maps each description to a fixed list of codes. Unrecognised text becomes `UNKNOWN_1`, `UNKNOWN_2` and so on, with a category chosen by the user. The server never receives the original text.

## Why

- A description field could carry a name or ID if the parser misreads a row. A fixed list can't.
- It removes the route for prompt injection through pay-code text.
- The assistant was already meant to see canonical codes only.

## Consequences

- The browser must translate codes back to the user's own wording for display, the letter and the workbook.
- A new pay code needs a small schema update. Until then it works as `UNKNOWN`.
- Stub totals (gross, deductions, net) are added to the schema, because the totals check needs them. Individual deductions aren't sent, except overpayment recoveries.
