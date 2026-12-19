import { createTesterKey } from '@paystub-checker/edge/key-hashes';
import { vi } from 'vitest';
import type { ApiEvent } from '../src/api-handler.ts';
import { PARAMETER, type ParameterName, type ReadParameter } from '../src/parameters.ts';

export const ORIGIN_SECRET = 'o'.repeat(64);
export const MARKER = 'MARKER-must-never-be-logged';

export const alice = createTesterKey('alice', Buffer.alloc(32, 1), Buffer.alloc(16, 2));
export const bob = createTesterKey('bob', Buffer.alloc(32, 3), Buffer.alloc(16, 4));

export const storedParameters: Readonly<Record<ParameterName, string>> = {
  [PARAMETER.ORIGIN_SECRET]: ORIGIN_SECRET,
  [PARAMETER.KEY_HASHES]: JSON.stringify([alice.keyHash, bob.keyHash]),
};

export const readerOf =
  (parameters: Readonly<Partial<Record<ParameterName, string>>>): ReadParameter =>
  async (name) => {
    const value = parameters[name];
    if (value === undefined) throw new Error(`No ${name} ${MARKER}`);
    return value;
  };

export const eventWith = (headers: ApiEvent['headers']): ApiEvent => ({
  headers,
  requestContext: { requestId: 'request-1=' },
});

/** Records everything written through console, so a test can search all of it. */
export const captureConsole = (): (() => string) => {
  const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
    vi.spyOn(console, method).mockImplementation(() => undefined),
  );
  return () => spies.flatMap(({ mock }) => mock.calls.map((callArguments) => callArguments.join(' '))).join('\n');
};
