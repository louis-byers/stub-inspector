// Usage: terraform -chdir=infra test -json -verbose | node scripts/check-limits.ts
// Fails if any planned route has no throttle, or any planned Lambda function has no reserved concurrency.
import { readFileSync } from 'node:fs';

interface PlannedResource {
  readonly address: string;
  readonly type: string;
  readonly change: { readonly after: unknown };
}
interface TestMessage {
  readonly test_plan?: { readonly resource_changes?: readonly PlannedResource[] };
  readonly test_summary?: { readonly status: string };
}
interface Route {
  readonly route_key: string;
}
interface RouteThrottle extends Route {
  readonly throttling_rate_limit: number | null;
  readonly throttling_burst_limit: number | null;
}

const messages = readFileSync(0, 'utf8').trim().split('\n').map((line) => JSON.parse(line) as TestMessage);

const findProblems = (resources: readonly PlannedResource[]): readonly string[] => {
  const ofType = (type: string) => resources.filter((resource) => resource.type === type);
  const routeThrottles = ofType('aws_apigatewayv2_stage').flatMap(
    ({ change }) => (change.after as { readonly route_settings: readonly RouteThrottle[] }).route_settings,
  );
  const hasThrottle = (routeKey: string): boolean =>
    routeThrottles.some(
      ({ route_key, throttling_rate_limit, throttling_burst_limit }) =>
        route_key === routeKey && Number(throttling_rate_limit) > 0 && Number(throttling_burst_limit) > 0,
    );
  const hasReservedConcurrency = ({ change }: PlannedResource): boolean =>
    Number((change.after as { readonly reserved_concurrent_executions?: number }).reserved_concurrent_executions) > 0;
  return [
    ...ofType('aws_apigatewayv2_route')
      .filter(({ change }) => !hasThrottle((change.after as Route).route_key))
      .map(({ address }) => `${address} has no throttle.`),
    ...ofType('aws_lambda_function')
      .filter((lambdaFunction) => !hasReservedConcurrency(lambdaFunction))
      .map(({ address }) => `${address} has no reserved concurrency.`),
  ];
};

const plans = messages.flatMap(({ test_plan: plan }) => (plan ? [plan.resource_changes ?? []] : []));
const didTestsPass = messages.some(({ test_summary: summary }) => summary?.status === 'pass');
const problems = [
  ...(didTestsPass && plans.length > 0 ? [] : ['"terraform test" failed, or ran without -verbose.']),
  ...plans.flatMap(findProblems),
];
problems.forEach((problem) => console.error(problem));
if (problems.length > 0) process.exitCode = 1;
else console.log(`Every route and function has its limits in ${plans.length} plans.`);
