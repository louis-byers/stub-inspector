# 0003: Claude Haiku 5.5 with standalone Guardrails

Status: accepted, 2026-12-19

## Decision

- Use Claude Haiku 5.5 through the US inference profile `us.anthropic.claude-haiku-5-5` on `bedrock-runtime`.
- Call `ApplyGuardrail` separately, before and after the model.
- Force one tool call and validate it with zod. Don't use strict schema mode.

## Why

- **Model:** the tasks are short and tightly constrained, and the price is low ($0.11 in, $0.55 out per million tokens). It accepts forced tool calls, which the assistant depends on. It also works with data retention turned off.
- **US profile:** costs 10% more than global routing and keeps data in the US.
- **Standalone Guardrails:** guardrails attached to a model call don't check tool arguments, which is where all our output is.
- **No strict mode:** compiling a schema can take about 90 seconds and is cached for only 24 hours. Low traffic would mean a timeout for the first user each day.

## Alternatives

- **A larger model:** more capable, but more expensive, and not obviously needed. Reconsider if testing shows poor proposals.
- **No model:** the template and manual cards already cover everything. The assistant is in scope for the first release, so it stays, but nothing depends on it.

## Consequences

- AWS lists end of life no sooner than October 7, 2027. Changing the model is a one-line pull request.
- Guardrails cost more than the model does per assistant turn.

Sources: [model card](https://docs.aws.amazon.com/bedrock/latest/userguide/model-card-anthropic-claude-haiku-5-5.html), [Guardrails and tools](https://docs.aws.amazon.com/bedrock/latest/userguide/guardrails-use-converse-api.html), [structured output](https://docs.aws.amazon.com/bedrock/latest/userguide/structured-output.html).
