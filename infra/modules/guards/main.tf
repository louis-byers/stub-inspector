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

variable "project_tag" {
  type = string
}

locals {
  monthly_ceiling_usd   = 20
  budget_alert_percents = [50, 80, 100]
  rate_window_seconds   = 300
  requests_per_ip       = 500
}

resource "aws_budgets_budget" "monthly" {
  name         = "paystub-checker-monthly"
  budget_type  = "COST"
  limit_amount = local.monthly_ceiling_usd
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Counts nothing until the "project" tag is activated for billing. See docs/DEPLOY.md.
  cost_filter {
    name   = "TagKeyValue"
    values = [format("user:project$%s", var.project_tag)]
  }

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

  # The Free plan appears to refuse rules that match a path, so this is the only one (ADR 0004).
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

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "paystub-checker"
    sampled_requests_enabled   = false
  }
}

output "web_acl_arn" {
  value = aws_wafv2_web_acl.site.arn
}
