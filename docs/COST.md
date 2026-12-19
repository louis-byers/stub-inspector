# Cost model

Status: Phase 0 draft. Prices are for us-west-2, from the AWS Price List API and pricing pages, fetched 2026-12-19. Recheck before launch.

## Summary

| Scenario | Monthly cost |
| --- | --- |
| Testing by the owner only | **under $1** |
| Expected traffic (300 users) | **about $5** |
| Every route at its throttle limit all month, kill switch failed | **about $45** |
| Same, with every Lambda also running non-stop | **about $156** |
| Ceiling for the kill switch, set by the owner | **$20** |

The last two traffic scenarios need the kill switch to fail for a whole month. Its request alarm should fire in about 30 minutes, by which time the excess is a few cents.

The ceiling counts only costs tagged as this project, so other projects in the same AWS account don't trigger its alerts. Costs that AWS doesn't tag aren't counted.

A model budget fully used every day costs about $15 a month, so normal use stays under the $20 ceiling.

These totals exclude domain registration, tax, and one open question about throttled requests (see below).

## Expected traffic

Assumes 300 users a month, each running 4 checks, 1.5 letters and 5 assistant turns: about 3,450 API requests.

| Item | Calculation | Cost |
| --- | --- | --- |
| CloudFront Free plan (includes WAF and a Route 53 zone) | Flat | $0.00 |
| Assistant | 1,500 turns × $0.0027 | $4.05 |
| Letters | 450 × $0.0020 | $0.90 |
| Lambda | Within the free tier; about $0.05 without it | $0.00 |
| API Gateway | 3,450 × $1.00 per million | under $0.01 |
| DynamoDB, logs, S3, alarms | Small volumes | under $0.50 |
| **Total** | | **about $5** |

More than half of an assistant turn's cost ($0.0016) is Guardrails: up to four 1,000-character units, each checked for personal details, topics and prompt attacks.

## At the throttle limits

All four routes running at their full rate for a 730-hour month: 7.4 million requests.

| Item | Calculation | Cost |
| --- | --- | --- |
| CloudFront Free plan | Flat, no overage | $0.00 |
| API Gateway | 7.36M × $1.00 per million | $7.36 |
| Lambda, typical durations | Including the authorizer, no free tier | $14.51 |
| DynamoDB | About 2.6 writes per second | $4.27 |
| Logs | About 6.6 GB | $3.31 |
| Bedrock | Capped at $0.50 per day | $15.21 |
| **Total** | | **about $45** |

**Absolute worst case.** Replace two lines:

- Lambda with all reserved concurrency busy every second (3.25 GB): $113.88.
- DynamoDB pinned at its 10-writes-per-second cap: $16.43.

That gives about **$156**.

## Why the model budget matters

Without the daily cap, letters and assistant turns at their throttle limits would cost about **$4,800 a month**. The throttles alone don't protect against this; the budget counter does.

At $0.50 a day, the budget covers about 185 assistant turns or 250 letters. The assistant stops at 80%, or about 148 turns. Use at 300 users would be about 50 turns and 15 letters a day.

## Why a flat-rate edge

| | Free plan | Pay as you go |
| --- | --- | --- |
| Normal month | $0.00 | about $8.50 |
| Flood of 100 million requests and 10 TB | $0.00 | about $940 |

The second figure is $60 for WAF, $90 for requests and $783 for data transfer, plus fixed fees. The plan is cheaper and also removes the largest open-ended risk. See [ADR 0004](adr/0004-waf-and-cloudfront-plan.md).

The plan's allowance is 1 million requests and 100 GB a month. Instead of charging for overuse, AWS may reduce performance.

## Unknowns

- **Throttled requests.** AWS's documentation doesn't say whether HTTP API requests rejected with 429 are billed. If they are, a distributed flood that gets past WAF costs $1.00 per million until the alarm makes the edge block it. At 1,000 requests per second, 30 minutes costs about $1.80. Traffic sent straight to the API hostname skips the edge block, and would keep costing $1.00 per million until the owner acts.
- **Free Tier accounts** can't use CloudFront flat-rate plans. The owner needs to check the account type.
- **Domain registration** depends on the name and registrar.

## Unit prices

| Service | Price |
| --- | --- |
| CloudFront Free plan | $0 per month (Pro is $15) |
| HTTP API | $1.00 per million requests |
| Lambda (ARM) | $0.0000133334 per GB-second, plus $0.20 per million requests |
| DynamoDB on-demand | $0.625 per million writes, $0.125 per million reads |
| CloudWatch Logs | $0.50 per GB |
| Claude Haiku 5.5, US routing | $0.11 per million input tokens, $0.55 per million output |
| Guardrails, per 1,000 text units | Personal details $0.10, topics $0.15, prompt attack $0.15; custom patterns free |
| WAF, pay as you go | $5 per ACL, $1 per rule, $0.60 per million requests |
| CloudFront, pay as you go | $0.085 per GB, $0.01 per 10,000 HTTPS requests |
| AWS Budgets | First two budgets with actions free |

Assumed tokens, to be replaced with measurements in milestones 1.15 and 1.16: around 5,000 input and 1,000 output per assistant turn, and less than 2,000 output per letter.

## Sources

- [CloudFront pricing and plans](https://aws.amazon.com/cloudfront/pricing/), [flat-rate plan details](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html), [pay-as-you-go](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/)
- [API Gateway](https://aws.amazon.com/api-gateway/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [DynamoDB](https://aws.amazon.com/dynamodb/pricing/on-demand/), [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/), [WAF](https://aws.amazon.com/waf/pricing/)
- [Bedrock and Guardrails](https://aws.amazon.com/bedrock/pricing/), [Budgets](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/)
- Machine-readable prices: `https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/{service}/current/us-west-2/index.json`
