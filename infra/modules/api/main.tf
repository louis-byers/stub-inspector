terraform {
  required_providers {
    archive = {
      source = "hashicorp/archive"
    }
    aws = {
      source = "hashicorp/aws"
    }
    random = {
      source = "hashicorp/random"
    }
  }
}

locals {
  hostname   = "api.${var.domain_name}"
  is_private = var.access_mode == "private"
  # Limits come from DESIGN.md section 4. CI fails if a route has no throttle or a function has no reserved concurrency.
  routes = {
    health = { route_key = "GET /api/health", requests_per_second = 1, burst = 5 }
  }
}

resource "aws_apigatewayv2_api" "api" {
  name                         = "paystub-checker"
  protocol_type                = "HTTP"
  disable_execute_api_endpoint = true
}

# Access logs stay off: they would hold IP addresses.
resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.api.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_rate_limit  = 1
    throttling_burst_limit = 5
  }

  dynamic "route_settings" {
    for_each = local.routes
    content {
      route_key              = aws_apigatewayv2_route.route[route_settings.key].route_key
      throttling_rate_limit  = route_settings.value.requests_per_second
      throttling_burst_limit = route_settings.value.burst
    }
  }
}

resource "aws_apigatewayv2_integration" "handler" {
  for_each               = local.routes
  api_id                 = aws_apigatewayv2_api.api.id
  integration_type       = "AWS_PROXY"
  integration_uri        = aws_lambda_function.function[each.key].invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "route" {
  for_each           = local.routes
  api_id             = aws_apigatewayv2_api.api.id
  route_key          = each.value.route_key
  target             = "integrations/${aws_apigatewayv2_integration.handler[each.key].id}"
  authorization_type = local.is_private ? "CUSTOM" : "NONE"
  authorizer_id      = local.is_private ? aws_apigatewayv2_authorizer.tester_key.id : null
}

# API Gateway answers 401 itself when either header is missing.
# Public mode keeps this, unused: API Gateway reportedly won't delete an authorizer while a route still uses it.
resource "aws_apigatewayv2_authorizer" "tester_key" {
  api_id                            = aws_apigatewayv2_api.api.id
  name                              = "tester-key"
  authorizer_type                   = "REQUEST"
  authorizer_uri                    = aws_lambda_function.function["authorizer"].invoke_arn
  authorizer_payload_format_version = "2.0"
  authorizer_result_ttl_in_seconds  = 300
  enable_simple_responses           = true
  identity_sources                  = ["$request.header.x-tester-key", "$request.header.x-origin-verify"]
}

# A wildcard, so public certificate logs don't show the API's hostname. ACM gives a wildcard the same
# validation record as its base domain in every Region, so the site certificate's record covers this one.
resource "aws_acm_certificate" "api" {
  domain_name       = "*.${var.domain_name}"
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate_validation" "api" {
  certificate_arn         = aws_acm_certificate.api.arn
  validation_record_fqdns = [var.certificate_validation_fqdn]
}

resource "aws_apigatewayv2_domain_name" "api" {
  domain_name = local.hostname
  domain_name_configuration {
    certificate_arn = aws_acm_certificate_validation.api.certificate_arn
    endpoint_type   = "REGIONAL"
    security_policy = "TLS_1_2"
  }
}

resource "aws_apigatewayv2_api_mapping" "api" {
  api_id      = aws_apigatewayv2_api.api.id
  domain_name = aws_apigatewayv2_domain_name.api.id
  stage       = aws_apigatewayv2_stage.default.id
}

resource "aws_route53_record" "api" {
  zone_id = var.zone_id
  name    = local.hostname
  type    = "A"
  alias {
    name                   = aws_apigatewayv2_domain_name.api.domain_name_configuration[0].target_domain_name
    zone_id                = aws_apigatewayv2_domain_name.api.domain_name_configuration[0].hosted_zone_id
    evaluate_target_health = false
  }
}
