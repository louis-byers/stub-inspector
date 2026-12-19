# 0007: Trigger the kill switch from CloudWatch first

Status: accepted, 2026-12-19. Departs from the proposal.

## Context

The proposal triggers the kill switch from AWS Budgets. Budgets updates up to three times a day, 8 to 12 hours behind, so a spike could run for most of a day.

## Decision

Use three layers:

1. A daily model budget, checked before every model call.
2. A CloudWatch alarm on API request count, which reacts in about 30 minutes.
3. AWS Budgets at 100% of the monthly ceiling, as a backstop.

Layers 2 and 3 run the same Lambda. It turns off model calls, lowers throttles, and republishes the edge function in paused mode, so that API requests stop at CloudFront.

## Alternatives

**AWS's budget controls for AI spend** react within minutes, but need an AWS Organizations management account, apply to all models, and act only on member accounts.

## Consequences

- A genuine surge could pause the API. Restoring takes one command.
- The kill-switch Lambda needs permission to update and publish that one CloudFront Function.

Source: [Budgets update timing](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).
