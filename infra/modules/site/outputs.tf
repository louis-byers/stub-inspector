output "name_servers" {
  value = aws_route53_zone.site.name_servers
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}

output "bucket" {
  value = aws_s3_bucket.site.id
}

output "bucket_url" {
  value = "https://${aws_s3_bucket.site.bucket_regional_domain_name}"
}

output "zone_id" {
  value = aws_route53_zone.site.zone_id
}

output "certificate_validation_fqdn" {
  value = aws_route53_record.certificate_validation.fqdn
}
