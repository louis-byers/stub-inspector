output "name_servers" {
  description = "Add these as NS records for the site's hostname at the parent domain's DNS provider."
  value       = module.site.name_servers
}

output "site_url" {
  value = "https://${var.domain_name}"
}

output "distribution_id" {
  value = module.site.distribution_id
}

output "site_bucket" {
  value = module.site.bucket
}

output "bucket_url" {
  description = "Direct S3 address, which must refuse requests."
  value       = module.site.bucket_url
}

output "api_url" {
  description = "Direct API address, which must refuse requests."
  value       = "https://${module.api.hostname}"
}

output "default_api_url" {
  description = "The API's disabled default address, which must refuse requests."
  value       = module.api.default_endpoint
}
