terraform {
  required_providers {
    aws = {
      source = "hashicorp/aws"
    }
  }
}

variable "alert_email" {
  type = string
}

locals {
  monthly_ceiling_usd   = 20
  budget_alert_percents = [50, 80, 100]
  rate_window_seconds   = 300
  requests_per_ip       = 500
  # Rules for one path. If the Free plan refuses these, remove the entries: the general rule remains.
  path_rate_rules = {
    api          = { priority = 1, path = "/api/", match = "STARTS_WITH", requests_per_ip = 60 }
    gate-session = { priority = 2, path = "/gate/session", match = "EXACTLY", requests_per_ip = 10 }
  }
  # CloudFront tidies a path before choosing the origin, so the path rules must count odd spellings too.
  path_transformations = ["URL_DECODE", "NORMALIZE_PATH"]
}

resource "aws_budgets_budget" "monthly" {
  name         = "paystub-checker-monthly"
  budget_type  = "COST"
  limit_amount = local.monthly_ceiling_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  dynamic "notification" {
    for_each = local.budget_alert_percents
    content {
      comparison_operator        = "GREATER_THAN"
      notification_type          = "ACTUAL"
      threshold                  = notification.value
      threshold_type             = "PERCENTAGE"
      subscriber_email_addresses = [var.alert_email]
    }
  }
}

# CloudFront requires its web ACL to be in us-east-1. Sampled requests stay off: they hold IP addresses.
resource "aws_wafv2_web_acl" "site" {
  region = "us-east-1"
  name   = "paystub-checker"
  scope  = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "all-requests"
    priority = 0
    action {
      block {}
    }
    statement {
      rate_based_statement {
        aggregate_key_type    = "IP"
        evaluation_window_sec = local.rate_window_seconds
        limit                 = local.requests_per_ip
      }
    }
    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "all-requests"
      sampled_requests_enabled   = false
    }
  }

  dynamic "rule" {
    for_each = local.path_rate_rules
    content {
      name     = rule.key
      priority = rule.value.priority
      action {
        block {}
      }
      statement {
        rate_based_statement {
          aggregate_key_type    = "IP"
          evaluation_window_sec = local.rate_window_seconds
          limit                 = rule.value.requests_per_ip
          scope_down_statement {
            byte_match_statement {
              positional_constraint = rule.value.match
              search_string         = rule.value.path
              field_to_match {
                uri_path {}
              }
              dynamic "text_transformation" {
                for_each = local.path_transformations
                content {
                  priority = text_transformation.key
                  type     = text_transformation.value
                }
              }
            }
          }
        }
      }
      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = rule.key
        sampled_requests_enabled   = false
      }
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "paystub-checker"
    sampled_requests_enabled   = false
  }
}

output "web_acl_arn" {
  value = aws_wafv2_web_acl.site.arn
}
