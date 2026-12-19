variable "access_mode" {
  type = string
}

variable "domain_name" {
  type = string
}

variable "web_acl_arn" {
  type = string
}

variable "api_hostname" {
  type = string
}

variable "origin_secret" {
  type      = string
  sensitive = true
}
