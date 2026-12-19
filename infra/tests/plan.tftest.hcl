# Plans both modes without AWS access. CI pipes the result to scripts/check-limits.ts.

mock_provider "aws" {
  # Terraform won't accept made-up text where AWS expects JSON.
  mock_data "aws_iam_policy_document" {
    defaults = { json = "{}" }
  }
}

variables {
  domain_name = "paystub.example.com"
  alert_email = "you@example.com"
}

run "private_mode" {
  command = plan
  variables {
    access_mode = "private"
  }
}

run "public_mode" {
  command = plan
  variables {
    access_mode = "public"
  }
}
