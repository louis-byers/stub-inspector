output "hostname" {
  # Waits for the DNS record, so CloudFront isn't pointed at a name that doesn't exist yet.
  value = aws_route53_record.api.name
}

output "origin_secret" {
  value     = random_password.origin_secret.result
  sensitive = true
}

output "default_endpoint" {
  value = aws_apigatewayv2_api.api.api_endpoint
}
