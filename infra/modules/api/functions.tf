locals {
  bundles_directory = "${path.root}/../services/api/dist"
  # The same names are in services/api/src/parameters.ts.
  origin_secret_parameter = "/paystub-checker/origin-secret"
  key_hashes_parameter    = "/paystub-checker/tester-key-hashes"
  parameter_arn_prefix    = "arn:aws:ssm:us-west-2:${data.aws_caller_identity.current.account_id}:parameter"

  all_functions = {
    authorizer = {
      memory_mb            = 256
      timeout_seconds      = 3
      reserved_concurrency = 2
      parameters           = [local.origin_secret_parameter, local.key_hashes_parameter]
    }
    health = {
      memory_mb            = 256
      timeout_seconds      = 3
      reserved_concurrency = 1
      parameters           = [local.origin_secret_parameter]
    }
  }
  functions = { for name, settings in local.all_functions : name => settings if local.is_private || name != "authorizer" }
}

data "aws_caller_identity" "current" {}

resource "random_password" "origin_secret" {
  length  = 64
  special = false
}

# The tester key hashes are in a second parameter, which the deploy script writes to keep them out of Terraform.
resource "aws_ssm_parameter" "origin_secret" {
  name  = local.origin_secret_parameter
  type  = "SecureString"
  value = random_password.origin_secret.result
}

data "archive_file" "bundle" {
  for_each         = local.functions
  type             = "zip"
  source_file      = "${local.bundles_directory}/${each.key}/index.mjs"
  output_path      = "${local.bundles_directory}/${each.key}.zip"
  output_file_mode = "0644"
}

resource "aws_cloudwatch_log_group" "function" {
  for_each          = local.functions
  name              = "/aws/lambda/paystub-checker-${each.key}"
  retention_in_days = 7
}

data "aws_iam_policy_document" "assume_role" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

data "aws_iam_policy_document" "function" {
  for_each = local.functions
  statement {
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.function[each.key].arn}:*"]
  }
  # Decrypting needs no extra permission, because these use the account's default SSM key.
  statement {
    actions   = ["ssm:GetParameter"]
    resources = [for name in each.value.parameters : "${local.parameter_arn_prefix}${name}"]
  }
}

resource "aws_iam_role" "function" {
  for_each           = local.functions
  name               = "paystub-checker-${each.key}"
  assume_role_policy = data.aws_iam_policy_document.assume_role.json
}

resource "aws_iam_role_policy" "function" {
  for_each = local.functions
  name     = "logs-and-parameters"
  role     = aws_iam_role.function[each.key].id
  policy   = data.aws_iam_policy_document.function[each.key].json
}

resource "aws_lambda_function" "function" {
  for_each                       = local.functions
  function_name                  = "paystub-checker-${each.key}"
  role                           = aws_iam_role.function[each.key].arn
  runtime                        = "nodejs22.x"
  architectures                  = ["arm64"]
  handler                        = "index.handler"
  filename                       = data.archive_file.bundle[each.key].output_path
  source_code_hash               = data.archive_file.bundle[each.key].output_base64sha256
  memory_size                    = each.value.memory_mb
  timeout                        = each.value.timeout_seconds
  reserved_concurrent_executions = each.value.reserved_concurrency
  logging_config {
    log_format = "Text"
    log_group  = aws_cloudwatch_log_group.function[each.key].name
  }
}

resource "aws_lambda_permission" "api_gateway" {
  for_each      = local.functions
  function_name = aws_lambda_function.function[each.key].function_name
  action        = "lambda:InvokeFunction"
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.api.execution_arn}/*"
}
