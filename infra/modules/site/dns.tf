resource "aws_route53_zone" "site" {
  name = var.domain_name
}

# CloudFront requires its certificate to be in us-east-1.
resource "aws_acm_certificate" "site" {
  region            = "us-east-1"
  domain_name       = var.domain_name
  validation_method = "DNS"
  lifecycle {
    create_before_destroy = true
  }
}

locals {
  # One hostname, so there is exactly one validation record.
  certificate_validation = one(aws_acm_certificate.site.domain_validation_options)
}

resource "aws_route53_record" "certificate_validation" {
  zone_id = aws_route53_zone.site.zone_id
  name    = local.certificate_validation.resource_record_name
  type    = local.certificate_validation.resource_record_type
  records = [local.certificate_validation.resource_record_value]
  ttl     = 300
}

# Waits until the parent domain's NS records point here. Run "make zone" first.
resource "aws_acm_certificate_validation" "site" {
  region                  = "us-east-1"
  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [aws_route53_record.certificate_validation.fqdn]
}

resource "aws_route53_record" "site" {
  for_each = toset(["A", "AAAA"])
  zone_id  = aws_route53_zone.site.zone_id
  name     = var.domain_name
  type     = each.value
  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}
