# Deploying

Run everything from your own machine, never from CI or the dev container. You need Node 22.18 or later, Terraform 1.11 or later, AWS CLI v2, and short-lived AWS credentials in your shell (for example `aws sso login`, then `export AWS_PROFILE=...`).

## First deploy

Before you start, the account's Lambda quota for "Concurrent executions" in us-west-2 must be at least 111. Request 1,000 in Service Quotas. `make deploy` stops without changing anything if it is too low.

1. `cp infra/terraform.example.tfvars infra/terraform.tfvars`, then fill in the site's hostname and the alert email. The file is git-ignored.
2. `make bootstrap` creates the state bucket. Its own small state stays in `infra/bootstrap/terraform.tfstate`: keep that file, because later commands read the bucket name from it.
3. `make zone` creates the DNS zone and prints four name servers.
4. At the parent domain's DNS provider, add those four as `NS` records for the site's hostname. Wait until `dig +short NS <hostname>` returns them.
5. `make key-create KEY=<name>` for each tester. Use a nickname. The key is written to `.tester-keys/<name>.key`.
6. `make deploy`. Read the plan and type `yes`. Certificate validation stops here if step 4 isn't finished. If it times out, fix the records and run `make deploy` again.
7. `make smoke KEY=<name>` checks the live site.
8. In the CloudFront console, confirm that the distribution is on the Free plan.
9. Open the confirmation link that AWS emails to the alert address. The API request alarm can't send email until you do.
10. **About a day later, turn on the cost tag.** Budget alerts count only costs tagged `project = paystub-checker`, and they see $0 until this is done:

    ```
    aws ce update-cost-allocation-tags-status --cost-allocation-tags-status TagKey=project,Status=Active
    ```

    If AWS says the tag doesn't exist, wait and try again: new tags take up to 24 hours to appear. If the account belongs to an AWS organization, run this from its management account.

## Later

- **Deploy a change:** `make deploy`, then `make smoke KEY=<name>`.
- **Add or revoke a tester:** `make key-create KEY=<name>` or `make key-revoke KEY=<name>`, then `make deploy`. Nothing changes on the site until the deploy.
- **If a deploy fails partway,** run it again. The API's key list changes first, so a revoked key is never left valid there, but the edge keeps the old list until a deploy succeeds.
- **Check revocation:** create a spare key and deploy. Copy its `.key` file to `.tester-keys/old.key`, because revoking deletes the original. Revoke it, deploy, wait five minutes, then run `make smoke KEY=<name> REVOKED=.tester-keys/old.key`. Delete the copy afterwards.
- Smoke results for odd paths such as `/x/../api/health`: with a key, 404 means the edge function sees the raw path, and 200 means CloudFront tidied it first. Both are safe.
- The API's key list holds about 24 testers, the most that fits in one free SSM parameter.
- Back up `.tester-keys/hashes.json`. Deploying without it locks every tester out.
