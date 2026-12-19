// Usage: node scripts/smoke.ts <key-name> [file-holding-a-revoked-key]
// Checks the deployed site in private mode. Run it from the owner's machine after a deploy.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { get } from 'node:https';
import { join } from 'node:path';
import { SSMClient } from '@aws-sdk/client-ssm';
import { ACCESS_MODE, securityHeaders } from '../packages/edge/src/security-headers.ts';
import { createParameterReader, PARAMETER } from '../services/api/src/parameters.ts';
import { plainKeyPath } from './key-files.ts';

interface SmokeCheck {
  readonly description: string;
  readonly passed: boolean;
}

const INFRA_DIRECTORY = join(import.meta.dirname, '..', 'infra');
const TESTER_KEY_HEADER = 'x-tester-key';
const ORIGIN_SECRET_HEADER = 'x-origin-verify';
const HEALTH_PATH = '/api/health';
const CACHE_CONTROL_HEADER = 'cache-control';
const PAGE_CACHE_CONTROL = securityHeaders(ACCESS_MODE.PRIVATE)[CACHE_CONTROL_HEADER]?.value;
const API_CACHE_CONTROL = 'no-store';
const WRONG_KEY = `nobody.${'A'.repeat(43)}`;
const GATE_PATH = '/gate/';
const SITE_SCRIPT_PATTERN = /<script[^>]* src="([^"]+)"/;
const SITE_MARKER = '<div id="root">';
const GATE_MARKER = 'id="gate-form"';
const ODD_API_PATHS = [
  '/x/../api/health', '/gate/../api/health', '//api/health', '/API/health', '/%61pi/health', '/api%2Fhealth',
];
const REFUSED_STATUSES = [302, 400, 401, 403, 404];
const COOKIE_ATTRIBUTES = ['Secure', 'HttpOnly', 'SameSite=Strict', 'Path=/'];

const terraformOutput = (outputName: string): string =>
  execFileSync('terraform', [`-chdir=${INFRA_DIRECTORY}`, 'output', '-raw', outputName], { encoding: 'utf8' });

const siteUrl = terraformOutput('site_url');
const testerKey = readFileSync(plainKeyPath(process.argv[2] ?? ''), 'utf8').trim();

const request = (path: string, headers: Readonly<Record<string, string>> = {}): Promise<Response> =>
  fetch(`${siteUrl}${path}`, { headers, redirect: 'manual' });

const hasSecurityHeaders = (response: Response): boolean =>
  Object.entries(securityHeaders(ACCESS_MODE.PRIVATE))
    .filter(([headerName]) => headerName !== CACHE_CONTROL_HEADER)
    .every(([headerName, { value }]) => response.headers.get(headerName) === value);

const checkRefused = async (
  path: string,
  expectedStatus: number,
  headers: Readonly<Record<string, string>> = {},
): Promise<SmokeCheck> => {
  const response = await request(path, headers);
  return {
    description: `${path} without a valid key returns ${expectedStatus} (got ${response.status})`,
    passed:
      response.status === expectedStatus &&
      hasSecurityHeaders(response) &&
      (expectedStatus !== 302 || (response.headers.get('location') ?? '').endsWith(GATE_PATH)),
  };
};

const checkPage = async (
  path: string,
  marker: string,
  headers: Readonly<Record<string, string>> = {},
  expectedCacheControl = PAGE_CACHE_CONTROL,
): Promise<SmokeCheck> => {
  const response = await request(path, headers);
  const isExpectedPage = response.status === 200 && (await response.text()).includes(marker);
  return {
    description: `${path} loads with security headers and noindex (got ${response.status})`,
    passed:
      isExpectedPage &&
      hasSecurityHeaders(response) &&
      response.headers.get(CACHE_CONTROL_HEADER) === expectedCacheControl,
  };
};

/** The page's HTML loads even when its script is missing, and testers would then see a blank page. */
const checkSiteScript = async (headers: Readonly<Record<string, string>>): Promise<SmokeCheck> => {
  const siteHtml = await (await request('/', headers)).text();
  const scriptPath = SITE_SCRIPT_PATTERN.exec(siteHtml)?.[1] ?? '/missing-script';
  const response = await request(scriptPath, headers);
  return {
    description: `The page's script loads (${scriptPath}, got ${response.status})`,
    passed: response.status === 200 && (response.headers.get('content-type') ?? '').includes('javascript'),
  };
};

const checkStatus = (description: string, status: number, acceptedStatuses: readonly number[]): SmokeCheck => ({
  description: `${description} (got ${status})`,
  passed: acceptedStatuses.includes(status),
});

/** Sends the path exactly as written. fetch would tidy it first. */
const statusOfRawPath = (path: string, headers: Readonly<Record<string, string>>): Promise<number> =>
  new Promise((resolve, reject) => {
    get({ host: new URL(siteUrl).host, path, headers }, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    }).on('error', reject);
  });

const directStatus = async (baseUrl: string, headers: Readonly<Record<string, string>> = {}): Promise<number> =>
  (await fetch(`${baseUrl}${HEALTH_PATH}`, { headers })).status;

/** Sends the real origin secret straight to the API, because the edge would stop a revoked key first. */
const checkRevokedKey = async (revokedKeyFile: string): Promise<readonly SmokeCheck[]> => {
  const revokedKey = readFileSync(revokedKeyFile, 'utf8').trim();
  const readParameter = createParameterReader(new SSMClient({ region: 'us-west-2' }));
  const originSecret = await readParameter(PARAMETER.ORIGIN_SECRET);
  const edgeResponse = await request(HEALTH_PATH, { cookie: `__Host-pc_key=${revokedKey}` });
  const apiStatus = await directStatus(apiUrl, { [ORIGIN_SECRET_HEADER]: originSecret, [TESTER_KEY_HEADER]: revokedKey });
  return [
    checkStatus('The edge refuses the revoked key', edgeResponse.status, [401]),
    checkStatus('The API refuses the revoked key, even with the origin secret', apiStatus, [403]),
  ];
};

const revokedKeyFile = process.argv[3];
const apiUrl = terraformOutput('api_url');
const forgedHeaders = { [ORIGIN_SECRET_HEADER]: 'forged', [TESTER_KEY_HEADER]: testerKey };
const sessionResponse = await request('/gate/session', { [TESTER_KEY_HEADER]: testerKey });
const sessionCookie = sessionResponse.headers.get('set-cookie') ?? '';
const keyCookie = sessionCookie.split(';')[0] ?? '';
const bucketResponse = await fetch(`${terraformOutput('bucket_url')}/index.html`);

const checks: readonly SmokeCheck[] = [
  await checkPage('/gate/', GATE_MARKER),
  await checkPage('/robots.txt', 'Disallow: /'),
  await checkRefused('/', 302),
  await checkRefused('/index.html', 302),
  await checkRefused('/%69ndex.html', 302),
  await checkRefused('/', 302, { cookie: `__Host-pc_key=${WRONG_KEY}` }),
  await checkRefused('/', 302, { [TESTER_KEY_HEADER]: testerKey }),
  await checkRefused('/api/health', 401),
  await checkRefused('/gate/session', 401, { [TESTER_KEY_HEADER]: WRONG_KEY }),
  {
    description: `/gate/session accepts the key and sets a locked-down cookie (got ${sessionResponse.status})`,
    passed: sessionResponse.status === 204 && COOKIE_ATTRIBUTES.every((attribute) => sessionCookie.includes(attribute)),
  },
  await checkPage('/', SITE_MARKER, { cookie: keyCookie }),
  await checkSiteScript({ cookie: keyCookie }),
  await checkPage(HEALTH_PATH, '{"status":"ok"}', { cookie: keyCookie }, API_CACHE_CONTROL),
  ...(await Promise.all(
    ODD_API_PATHS.flatMap((path) => [
      statusOfRawPath(path, {}).then((status) => checkStatus(`${path} is refused without a key`, status, REFUSED_STATUSES)),
      // 200 is safe too. It would mean CloudFront tidies the path before the edge function sees it.
      statusOfRawPath(path, { cookie: keyCookie }).then((status) =>
        checkStatus(`${path} is harmless with a key`, status, [200, 429, ...REFUSED_STATUSES]),
      ),
    ]),
  )),
  checkStatus('The direct API hostname refuses a plain request', await directStatus(apiUrl), [401]),
  checkStatus('The direct API hostname refuses a forged secret', await directStatus(apiUrl, forgedHeaders), [403]),
  // 403 would mean the address is on, and only the authorizer refused the secret.
  checkStatus(
    'The default API address is off',
    await directStatus(terraformOutput('default_api_url'), forgedHeaders),
    [404],
  ),
  ...(revokedKeyFile ? await checkRevokedKey(revokedKeyFile) : []),
  {
    description: `The S3 bucket refuses direct requests (got ${bucketResponse.status})`,
    passed: bucketResponse.status === 403,
  },
];

checks.forEach(({ description, passed }) => console.log(`${passed ? 'ok  ' : 'FAIL'} ${description}`));
if (checks.some(({ passed }) => !passed)) process.exitCode = 1;
