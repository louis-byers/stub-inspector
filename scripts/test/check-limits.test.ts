import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const route = (routeKey: string) => ({
  address: `route ${routeKey}`, type: 'aws_apigatewayv2_route', change: { after: { route_key: routeKey } },
});
const stage = (...routeSettings: readonly object[]) => ({
  address: 'stage', type: 'aws_apigatewayv2_stage', change: { after: { route_settings: routeSettings } },
});
const throttle = (routeKey: string, rate: number | null = 1, burst: number | null = 5) => ({
  route_key: routeKey, throttling_rate_limit: rate, throttling_burst_limit: burst,
});
const lambda = (reservedConcurrency?: number | null) => ({
  address: 'function', type: 'aws_lambda_function',
  change: { after: { reserved_concurrent_executions: reservedConcurrency } },
});

const check = (plans: readonly (readonly object[] | undefined)[], status = 'pass') =>
  spawnSync(process.execPath, [join(import.meta.dirname, '..', 'check-limits.ts')], {
    input: [
      ...plans.map((resources) => ({ test_plan: { resource_changes: resources } })),
      { test_summary: { status } },
    ].map((message) => JSON.stringify(message)).join('\n'),
    encoding: 'utf8',
  });

const limited = [route('GET /a'), stage(throttle('GET /a')), lambda(1)];

describe('limit check', () => {
  it('passes when every route and function has its limits', () => {
    expect(check([limited])).toMatchObject({ status: 0, stderr: '' });
  });

  it.each([
    ['a route without a throttle', [...limited, route('POST /b')], 'route POST /b has no throttle'],
    ['a throttle without a rate', [route('GET /a'), stage(throttle('GET /a', null))], 'route GET /a has no throttle'],
    ['a throttle without a burst', [route('GET /a'), stage(throttle('GET /a', 1, 0))], 'route GET /a has no throttle'],
    ['a route and no stage', [route('GET /a')], 'route GET /a has no throttle'],
    ['a function with no setting', [lambda()], 'function has no reserved concurrency'],
    ['a function with null', [lambda(null)], 'function has no reserved concurrency'],
    ['a function with -1, which means no limit', [lambda(-1)], 'function has no reserved concurrency'],
  ])('fails on %s', (_description, resources, message) => {
    const result = check([limited, resources]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
  });

  it.each([
    ['routes', [lambda(1)], 'A plan has no aws_apigatewayv2_route'],
    ['functions', [route('GET /a'), stage(throttle('GET /a'))], 'A plan has no aws_lambda_function'],
    ['resources', undefined, 'A plan has no aws_apigatewayv2_route'],
  ])('fails when a plan has no %s, so a change in its format is noticed', (_description, resources, message) => {
    const result = check([limited, resources]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
  });

  it('fails when the plans are missing or terraform test failed', () => {
    expect(check([]).status).toBe(1);
    expect(check([limited], 'fail').status).toBe(1);
  });
});
