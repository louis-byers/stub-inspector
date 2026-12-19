# Milestone 1.13 makes this alarm run the kill switch too.
resource "aws_sns_topic" "alerts" {
  name = "paystub-checker-alerts"
}

# AWS emails a confirmation link. No alert arrives until the owner opens it.
resource "aws_sns_topic_subscription" "owner" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

resource "aws_cloudwatch_metric_alarm" "api_requests" {
  alarm_name          = "paystub-checker-api-requests"
  alarm_description   = "1,500 or more API requests in 15 minutes, twice in a row."
  namespace           = "AWS/ApiGateway"
  metric_name         = "Count"
  dimensions          = { ApiId = aws_apigatewayv2_api.api.id }
  statistic           = "Sum"
  period              = 900
  evaluation_periods  = 2
  comparison_operator = "GreaterThanOrEqualToThreshold"
  threshold           = 1500
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
}
