terraform {
  required_providers {
    aws = {
      source = "hashicorp/aws"
    }
  }
}

locals {
  origin_id = "site-bucket"
  # AWS's managed "CachingOptimized" policy. The Free plan doesn't allow custom policies.
  caching_optimized_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
  edge_functions_directory    = "${path.root}/../packages/edge/dist"
}

resource "aws_s3_bucket" "site" {
  bucket_prefix = "paystub-checker-site-"
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

data "aws_iam_policy_document" "site_bucket" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.site_bucket.json
}

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "paystub-checker-site"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "viewer" {
  for_each = toset(["viewer-request", "viewer-response"])
  name     = "paystub-checker-${each.value}"
  runtime  = "cloudfront-js-2.0"
  code     = file("${local.edge_functions_directory}/${each.value}.${var.access_mode}.js")
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  aliases             = [var.domain_name]
  default_root_object = "index.html"
  web_acl_id          = var.web_acl_arn

  origin {
    origin_id                = local.origin_id
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  default_cache_behavior {
    target_origin_id       = local.origin_id
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    cache_policy_id        = local.caching_optimized_policy_id
    compress               = true
    viewer_protocol_policy = "redirect-to-https"

    dynamic "function_association" {
      for_each = aws_cloudfront_function.viewer
      content {
        event_type   = function_association.key
        function_arn = function_association.value.arn
      }
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    minimum_protocol_version = "TLSv1.2_2021"
    ssl_support_method       = "sni-only"
  }
}

# The flat-rate plan: no charge and no overage charges. It covers the web ACL and DNS zone too.
resource "aws_pricingplanmanager_subscription" "free" {
  plan_family = "CloudFront"
  plan_tier   = "FREE"
  resource_arns = [
    aws_cloudfront_distribution.site.arn,
    var.web_acl_arn,
    aws_route53_zone.site.arn,
  ]
}
