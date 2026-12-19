import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiHandler } from '../src/api-handler.ts';
import { logRequest, ROUTE, type RequestLog } from '../src/logger.ts';
import { captureConsole, eventWith, MARKER, ORIGIN_SECRET, readerOf, storedParameters } from './test-data.ts';

const fromCloudFront = { 'x-origin-verify': ORIGIN_SECRET };
const errorBody = (code: string) => JSON.stringify({ error: { code, requestId: 'request-1=' } });

let consoleOutput: () => string;
beforeEach(() => {
  consoleOutput = captureConsole();
});
afterEach(() => vi.restoreAllMocks());

describe('API handler wrapper', () => {
  it('returns the result as uncached JSON when the origin secret is right', async () => {
    const handle = createApiHandler(ROUTE.HEALTH, readerOf(storedParameters), () => ({ status: 'ok' }));
    expect(await handle(eventWith(fromCloudFront))).toEqual({
      statusCode: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: '{"status":"ok"}',
    });
    expect(JSON.parse(consoleOutput())).toEqual({
      requestId: 'request-1=', route: 'GET /api/health', status: 200, latencyMilliseconds: expect.any(Number),
    });
  });

  it.each([undefined, '', 'forged', `${ORIGIN_SECRET} `, `forged,${ORIGIN_SECRET}`])(
    'refuses the origin secret %j before doing any work',
    async (originSecret) => {
      const respond = vi.fn(() => ({}));
      const handle = createApiHandler(ROUTE.HEALTH, readerOf(storedParameters), respond);
      const response = await handle(eventWith({ 'x-origin-verify': originSecret }));
      expect(response).toMatchObject({ statusCode: 403, body: errorBody('FORBIDDEN') });
      expect(respond).not.toHaveBeenCalled();
    },
  );

  it('refuses everything when the origin secret cannot be read', async () => {
    const respond = vi.fn(() => ({}));
    const response = await createApiHandler(ROUTE.HEALTH, readerOf({}), respond)(eventWith(fromCloudFront));
    expect(response).toMatchObject({ statusCode: 500, body: errorBody('INTERNAL_ERROR') });
    expect(respond).not.toHaveBeenCalled();
    expect(JSON.parse(consoleOutput())).toMatchObject({ status: 500, errorClass: 'Error' });
  });

  it.each([
    ['an error', new TypeError(MARKER, { cause: MARKER }), 'TypeError'],
    ['an error with a forged name', Object.assign(new RangeError('x'), { name: MARKER }), 'RangeError'],
    ['a string', MARKER, 'UnknownError'],
    ['an object', { message: MARKER, constructor: { name: MARKER } }, 'UnknownError'],
    ['undefined', undefined, 'UnknownError'],
  ])('reduces %s to its class', async (_description, thrown, errorClass) => {
    const handle = createApiHandler(ROUTE.HEALTH, readerOf(storedParameters), () => {
      throw thrown;
    });
    const event = {
      ...eventWith({ ...fromCloudFront, [MARKER]: MARKER, cookie: MARKER }),
      rawPath: `/${MARKER}`, rawQueryString: MARKER, queryStringParameters: { [MARKER]: MARKER }, body: MARKER,
    };
    const response = await handle(event);
    expect(response).toMatchObject({ statusCode: 500, body: errorBody('INTERNAL_ERROR') });
    expect(JSON.parse(consoleOutput())).toMatchObject({ errorClass });
    expect(JSON.stringify(response) + consoleOutput()).not.toContain(MARKER);
  });
});

describe('logger', () => {
  it('drops extra fields, and wrong values in known fields', () => {
    const everythingWrong = {
      requestId: `${MARKER} `, route: MARKER, status: MARKER, latencyMilliseconds: MARKER, error: MARKER,
      body: MARKER, [MARKER]: MARKER, toJSON: () => MARKER,
    };
    logRequest(everythingWrong as unknown as RequestLog);
    expect(JSON.parse(consoleOutput())).toEqual({
      requestId: null, route: null, status: null, latencyMilliseconds: null, errorClass: 'UnknownError',
    });
  });
});
