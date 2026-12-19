import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAuthorizer } from '../src/authorizer.ts';
import { PARAMETER } from '../src/parameters.ts';
import { alice, bob, captureConsole, eventWith, MARKER, ORIGIN_SECRET, readerOf, storedParameters } from './test-data.ts';

const authorize = createAuthorizer(readerOf(storedParameters));
const headersFor = (testerKey: string, originSecret = ORIGIN_SECRET) => ({
  'x-tester-key': testerKey,
  'x-origin-verify': originSecret,
});

describe('authorizer', () => {
  let consoleOutput: () => string;
  beforeEach(() => {
    consoleOutput = captureConsole();
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([alice.testerKey, bob.testerKey])('accepts a valid key with the origin secret', async (testerKey) => {
    expect(await authorize(eventWith(headersFor(testerKey)))).toEqual({ isAuthorized: true });
  });

  it.each(Object.entries({
    'wrong secret': `alice.${'A'.repeat(43)}`,
    "another tester's secret": `alice.${bob.testerKey.split('.')[1]}`,
    'unknown name': `carol.${alice.testerKey.split('.')[1]}`,
    'empty': '',
    'no dot': alice.testerKey.replace('.', ''),
    'trailing newline': `${alice.testerKey}\n`,
    'duplicate headers, which API Gateway joins': `${alice.testerKey},${alice.testerKey}`,
    'the stored hash': `alice.${alice.keyHash.secretHash}`,
  }))('refuses a key with: %s', async (_description, testerKey) => {
    expect(await authorize(eventWith(headersFor(testerKey)))).toEqual({ isAuthorized: false });
  });

  it('refuses a missing key', async () => {
    expect(await authorize(eventWith({ 'x-origin-verify': ORIGIN_SECRET }))).toEqual({ isAuthorized: false });
  });

  it.each(['', 'forged', ORIGIN_SECRET.slice(1), `${ORIGIN_SECRET},${ORIGIN_SECRET}`, `forged,${ORIGIN_SECRET}`])(
    'refuses a valid key with the origin secret %j',
    async (originSecret) => {
      expect(await authorize(eventWith(headersFor(alice.testerKey, originSecret)))).toEqual({ isAuthorized: false });
    },
  );

  it('refuses a valid key with no origin secret', async () => {
    expect(await authorize(eventWith({ 'x-tester-key': alice.testerKey }))).toEqual({ isAuthorized: false });
  });

  it('refuses a revoked key and still accepts the others', async () => {
    const authorizeAfterRevoking = createAuthorizer(
      readerOf({ ...storedParameters, [PARAMETER.KEY_HASHES]: JSON.stringify([bob.keyHash]) }),
    );
    expect(await authorizeAfterRevoking(eventWith(headersFor(alice.testerKey)))).toEqual({ isAuthorized: false });
    expect(await authorizeAfterRevoking(eventWith(headersFor(bob.testerKey)))).toEqual({ isAuthorized: true });
  });

  it('refuses every key when the key list is empty', async () => {
    const authorizeNobody = createAuthorizer(readerOf({ ...storedParameters, [PARAMETER.KEY_HASHES]: '[]' }));
    expect(await authorizeNobody(eventWith(headersFor(alice.testerKey)))).toEqual({ isAuthorized: false });
  });

  it.each(Object.entries({
    'everything fails': {},
    'the origin secret is missing': { [PARAMETER.KEY_HASHES]: storedParameters[PARAMETER.KEY_HASHES] },
    'the key list is missing': { [PARAMETER.ORIGIN_SECRET]: ORIGIN_SECRET },
    'the key list is malformed': { ...storedParameters, [PARAMETER.KEY_HASHES]: `[{"keyId":"${MARKER}"}]` },
    'the key list is not JSON': { ...storedParameters, [PARAMETER.KEY_HASHES]: MARKER },
  }))('fails without answering, because API Gateway would remember a refusal, when %s', async (_description, parameters) => {
    const result = createAuthorizer(readerOf(parameters))(eventWith(headersFor(alice.testerKey)));
    await expect(result).rejects.toThrow(/^The authorizer failed\.$/);
    expect(JSON.parse(consoleOutput())).toMatchObject({ status: 500, errorClass: expect.any(String) });
    expect(consoleOutput()).not.toContain(MARKER);
  });

  it('logs one line, without the key or the origin secret', async () => {
    await authorize(eventWith({ ...headersFor(alice.testerKey), [MARKER]: MARKER }));
    expect(JSON.parse(consoleOutput())).toEqual({
      requestId: 'request-1=', route: 'authorizer', status: 200, latencyMilliseconds: expect.any(Number),
    });
  });
});
