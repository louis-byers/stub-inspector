# 0004: Use WAF through the CloudFront Free flat-rate plan

Status: accepted, 2026-12-19. Replaces an earlier draft that chose the $15 Pro plan. Departs from the proposal's use of a CloudFront KeyValueStore.

## Decision

Use CloudFront's Free flat-rate plan. Put the tester-key hashes and the API pause switch in the CloudFront Function's own code instead of a KeyValueStore.

## Why

- It costs nothing, has no overage charges, and includes WAF with per-IP rate limits, CloudFront Functions, private S3 access and a Route 53 zone.
- Its allowance is 1 million requests and 100 GB a month, far above expected use.
- The only feature we needed from Pro was the KeyValueStore. With a handful of testers, a few hashes fit easily in the function.

## How it works without a KeyValueStore

- The deploy script builds the function from a template and a git-ignored file of salted hashes. Only hashes are used, never keys, and the generated file is git-ignored.
- Revoking a key means removing its hash and running the deploy script.
- The kill switch publishes the same function with its pause constant turned on. `terraform apply` restores it.

## Alternatives

| Option | Why not |
| --- | --- |
| Pro plan ($15 a month) | Pays mainly for a KeyValueStore. Upgrade if we outgrow the limits |
| Pay as you go, without WAF (about $0 normally) | Unbounded: a flood of 10 TB would cost hundreds of dollars |
| Pay as you go, with WAF (about $8.50 a month) | Costs more, and is still unbounded |
| API Gateway or S3 without CloudFront | No per-IP limits or edge gate, and S3 websites don't support HTTPS |
| A non-AWS CDN | Conflicts with the requirement to run on AWS, and adds another company that can see traffic |

## Consequences

- At most 5 WAF rules and 5 cache behaviours. The design uses 1 and 4.
- If use stays well above the allowance for months, AWS may slow delivery, but won't charge for it.
- Custom header policies aren't included, so a function sets security headers.
- Accounts using the AWS Free Tier can't use these plans. The owner's account isn't on it.
- One general per-IP rate rule. Rules that match a path appear to be refused: [another project](https://github.com/Zen-TM/logjam/pull/450) got `WAFFeatureNotIncludedInPricingPlanException` for one on a flat-rate plan. AWS doesn't document this.
- Needs Terraform AWS provider 6.69.0 or later.

Source: [flat-rate plans](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html).
