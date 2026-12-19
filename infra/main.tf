terraform {
  required_version = ">= 1.11"
  required_providers {
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.8"
    }
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.69"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.9"
    }
  }
  # The deploy script supplies the bucket name.
  backend "s3" {
    key          = "paystub-checker.tfstate"
    region       = "us-west-2"
    encrypt      = true
    use_lockfile = true
  }
}

locals {
  project_tag = "paystub-checker"
}

provider "aws" {
  region = "us-west-2"
  default_tags {
    tags = { project = local.project_tag, managed_by = "terraform" }
  }
}

module "guards" {
  source      = "./modules/guards"
  alert_email = var.alert_email
  project_tag = local.project_tag
}

module "site" {
  source        = "./modules/site"
  access_mode   = var.access_mode
  domain_name   = var.domain_name
  web_acl_arn   = module.guards.web_acl_arn
  api_hostname  = module.api.hostname
  origin_secret = module.api.origin_secret
}

module "api" {
  source                      = "./modules/api"
  access_mode                 = var.access_mode
  domain_name                 = var.domain_name
  zone_id                     = module.site.zone_id
  certificate_validation_fqdn = module.site.certificate_validation_fqdn
  alert_email                 = var.alert_email
}
