#!/usr/bin/env bash
# Usage: scripts/deploy.sh zone|site
#   zone  creates only the DNS zone and prints its name servers. Needed once, before the first deploy.
#   site  builds, tests, applies the infrastructure, uploads the site and clears the CDN cache.
# Runs on the owner's machine with short-lived AWS credentials.
set -euo pipefail
cd "$(dirname "$0")/.."

target="${1:-}"
plan_file="deploy.tfplan"
export AWS_REGION="us-west-2"
umask 077
trap 'rm -f "infra/${plan_file}"' EXIT

apply_confirmed_plan() {
  local state_bucket answer
  state_bucket="$(terraform -chdir=infra/bootstrap output -raw state_bucket)"
  terraform -chdir=infra init -input=false -reconfigure -backend-config="bucket=${state_bucket}"
  terraform -chdir=infra plan -input=false -out="${plan_file}" "$@"
  read -r -p 'Apply exactly this plan? Type "yes": ' answer
  if [[ "${answer}" != "yes" ]]; then
    echo "Nothing was changed."
    exit 1
  fi
  terraform -chdir=infra apply -input=false "${plan_file}"
}

case "${target}" in
  zone)
    apply_confirmed_plan -target=module.site.aws_route53_zone.site
    terraform -chdir=infra output name_servers
    ;;
  site)
    npm ci
    npm test
    apply_confirmed_plan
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
