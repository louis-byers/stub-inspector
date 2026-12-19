variable "access_mode" {
  description = "private: every page needs a tester key. public: no gate."
  type        = string
  default     = "private"
  validation {
    condition     = contains(["private", "public"], var.access_mode)
    error_message = "access_mode must be \"private\" or \"public\"."
  }
}

variable "domain_name" {
  description = "The site's full hostname. It gets its own Route 53 zone."
  type        = string
}

variable "alert_email" {
  description = "Where budget alerts are sent."
  type        = string
}
