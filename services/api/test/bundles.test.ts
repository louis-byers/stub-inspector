// Runs the files "npm run build" wrote, which are the ones that get deployed, against a local stand-in for SSM.
// Each runs in its own process, so everything it writes is captured.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PARAMETER, type ParameterName } from '../src/parameters.ts';
import { alice, bob, eventWith, MARKER, ORIGIN_SECRET, storedParameters } from './test-data.ts';

interface ParameterRequest {
  readonly target: string | undefined;
  readonly body: { readonly Name: ParameterName; readonly WithDecryption: boolean };
}

const MISSING_PORT = 1;
let parameterRequests: readonly ParameterRequest[] = [];

const parameterStore = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    const body = JSON.parse(Buffer.concat(chunks).toString()) as ParameterRequest['body'];
    parameterRequests = [...parameterRequests, { target: request.headers['x-amz-target'] as string, body }];
    response.setHeader('content-type', 'application/x-amz-json-1.1');
    response.end(JSON.stringify({ Parameter: { Name: body.Name, Value: storedParameters[body.Name] } }));
  });
});
beforeAll(() => new Promise<void>((resolve) => parameterStore.listen(0, '127.0.0.1', resolve)));
afterAll(() => new Promise((resolve) => parameterStore.close(resolve)));
beforeEach(() => {
  parameterRequests = [];
});

const RESULT_PREFIX = 'RESULT:';
const runBundle = async (functionName: string, headers: Readonly<Record<string, string>>, port?: number) => {
  const bundle = join(import.meta.dirname, '..', 'dist', functionName, 'index.mjs');
  const event = { ...eventWith({ ...headers, [MARKER]: MARKER }), rawQueryString: MARKER, body: MARKER };
  const script = `const { handler } = await import(${JSON.stringify(bundle)});
    console.log(${JSON.stringify(RESULT_PREFIX)} + JSON.stringify(await handler(${JSON.stringify(event)})));`;
  const { stdout, stderr } = await promisify(execFile)(process.execPath, ['--input-type=module', '--eval', script], {
    env: {
      AWS_REGION: 'us-west-2', AWS_ACCESS_KEY_ID: 'test', AWS_SECRET_ACCESS_KEY: 'test',
      AWS_ENDPOINT_URL_SSM: `http://127.0.0.1:${port ?? (parameterStore.address() as AddressInfo).port}`,
    },
  });
  expect(stdout + stderr).not.toContain(MARKER);
  const [logLine = '', resultLine = ''] = stdout.trim().split('\n');
  return {
    log: JSON.parse(logLine) as unknown,
    result: JSON.parse(resultLine.slice(RESULT_PREFIX.length)) as unknown,
    stderr,
  };
};

describe('built authorizer', () => {
  it('accepts a valid key, asking SSM for both decrypted parameters', async () => {
    const { result } = await runBundle('authorizer', {
      'x-tester-key': alice.testerKey, 'x-origin-verify': ORIGIN_SECRET,
    });
    expect(result).toEqual({ isAuthorized: true });
    expect(parameterRequests).toHaveLength(2);
    Object.values(PARAMETER).forEach((Name) =>
      expect(parameterRequests).toContainEqual({ target: 'AmazonSSM.GetParameter', body: { Name, WithDecryption: true } }),
    );
  });

  it('refuses a wrong key and a forged origin secret', async () => {
    const validHeaders = { 'x-tester-key': bob.testerKey, 'x-origin-verify': ORIGIN_SECRET };
    const results = await Promise.all([
      runBundle('authorizer', { ...validHeaders, 'x-tester-key': `bob.${'A'.repeat(43)}` }),
      runBundle('authorizer', { ...validHeaders, 'x-origin-verify': 'forged' }),
    ]);
    results.forEach(({ result }) => expect(result).toEqual({ isAuthorized: false }));
  });

  it('fails without answering when SSM is unreachable', async () => {
    const headers = { 'x-tester-key': bob.testerKey, 'x-origin-verify': ORIGIN_SECRET };
    await expect(runBundle('authorizer', headers, MISSING_PORT)).rejects.toThrow('The authorizer failed.');
  });
});

describe('built health check', () => {
  it('answers only with the origin secret', async () => {
    const [allowed, refused] = await Promise.all([
      runBundle('health', { 'x-origin-verify': ORIGIN_SECRET }),
      runBundle('health', { 'x-origin-verify': 'forged' }),
    ]);
    expect(allowed.result).toMatchObject({ statusCode: 200, body: '{"status":"ok"}' });
    expect(refused.result).toMatchObject({ statusCode: 403 });
    expect(allowed.log).toMatchObject({ route: 'GET /api/health', status: 200 });
  });

  it('returns a fixed error when SSM is unreachable', async () => {
    const { result } = await runBundle('health', { 'x-origin-verify': ORIGIN_SECRET }, MISSING_PORT);
    expect(result).toMatchObject({ statusCode: 500, body: expect.stringContaining('INTERNAL_ERROR') });
  });
});

it('Terraform and the functions use the same parameter names', () => {
  const terraform = readFileSync(join(import.meta.dirname, '../../../infra/modules/api/functions.tf'), 'utf8');
  Object.values(PARAMETER).forEach((name) => expect(terraform).toContain(`"${name}"`));
});
