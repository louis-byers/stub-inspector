// Usage: node scripts/smoke.ts <key-name>
// Checks the deployed site in private mode. Run it from the owner's machine after a deploy.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ACCESS_MODE, securityHeaders } from '../packages/edge/src/security-headers.ts';
import { plainKeyPath } from './key-files.ts';

interface SmokeCheck {
  readonly description: string;
  readonly passed: boolean;
}

const INFRA_DIRECTORY = join(import.meta.dirname, '..', 'infra');
const TESTER_KEY_HEADER = 'x-tester-key';
const CACHE_CONTROL_HEADER = 'cache-control';
const WRONG_KEY = `nobody.${'A'.repeat(43)}`;
const GATE_PATH = '/gate/';
const SITE_SCRIPT_PATTERN = /<script[^>]* src="([^"]+)"/;
const SITE_MARKER = '<div id="root">';
const GATE_MARKER = 'id="gate-form"';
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
): Promise<SmokeCheck> => {
  const response = await request(path, headers);
  const isExpectedPage = response.status === 200 && (await response.text()).includes(marker);
  return {
    description: `${path} loads with security headers and noindex (got ${response.status})`,
    passed:
      isExpectedPage &&
      hasSecurityHeaders(response) &&
      response.headers.get(CACHE_CONTROL_HEADER) === securityHeaders(ACCESS_MODE.PRIVATE)[CACHE_CONTROL_HEADER]?.value,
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
  {
    description: `The S3 bucket refuses direct requests (got ${bucketResponse.status})`,
    passed: bucketResponse.status === 403,
  },
];

checks.forEach(({ description, passed }) => console.log(`${passed ? 'ok  ' : 'FAIL'} ${description}`));
if (checks.some(({ passed }) => !passed)) process.exitCode = 1;
