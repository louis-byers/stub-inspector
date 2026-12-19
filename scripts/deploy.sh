#!/usr/bin/env bash
# Usage: scripts/deploy.sh zone|site
#   zone  creates only the DNS zone and prints its name servers. Needed once, before the first deploy.
#   site  checks the account, builds, tests, updates the API's key hashes, applies the infrastructure,
#         uploads the site and clears the CDN cache. It is safe to run again after a failure.
# Runs on the owner's machine with short-lived AWS credentials.
set -euo pipefail
cd "$(dirname "$0")/.."

target="${1:-}"
plan_file="deploy.tfplan"
export AWS_REGION="us-west-2"
umask 077
trap 'rm -f "infra/${plan_file}"' EXIT

# 11 reserved across all planned functions, plus the 100 that Lambda keeps unreserved (DESIGN.md section 4).
required_concurrency=111

check_concurrency_quota() {
  local quota
  quota="$(aws lambda get-account-settings --query AccountLimit.ConcurrentExecutions --output text)"
  if (( quota < required_concurrency )); then
    echo "The Lambda concurrency quota is ${quota}, but at least ${required_concurrency} is needed." >&2
    echo "Request 1,000 for \"Concurrent executions\" in Service Quotas (${AWS_REGION}). Nothing was changed." >&2
    exit 1
  fi
}

confirm_plan() {
  local state_bucket answer
  state_bucket="$(terraform -chdir=infra/bootstrap output -raw state_bucket)"
  terraform -chdir=infra init -input=false -reconfigure -backend-config="bucket=${state_bucket}"
  terraform -chdir=infra plan -input=false -out="${plan_file}" "$@"
  read -r -p 'Apply exactly this plan? Type "yes": ' answer
  if [[ "${answer}" != "yes" ]]; then
    echo "Nothing was changed."
    exit 1
  fi
}

apply_plan() {
  terraform -chdir=infra apply -input=false "${plan_file}"
}

case "${target}" in
  zone)
    confirm_plan -target=module.site.aws_route53_zone.site
    apply_plan
    terraform -chdir=infra output name_servers
    ;;
  site)
    check_concurrency_quota
    npm ci
    npm test
    confirm_plan
    # Before the apply, so a revoked key is already refused by the API if the apply then fails.
    node scripts/sync-key-hashes.ts
    apply_plan
    # The page goes last and old files stay, so no page ever points at a missing file.
    site_bucket="$(terraform -chdir=infra output -raw site_bucket)"
    aws s3 sync apps/web/dist "s3://${site_bucket}" --exclude index.html
    aws s3 cp apps/web/dist/index.html "s3://${site_bucket}/index.html"
    aws cloudfront create-invalidation --paths '/*' \
      --distribution-id "$(terraform -chdir=infra output -raw distribution_id)"
    ;;
  *)
    echo "Usage: scripts/deploy.sh zone|site" >&2
    exit 1
    ;;
esac
