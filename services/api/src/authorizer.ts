import { createHash } from 'node:crypto';
import { SSMClient } from '@aws-sdk/client-ssm';
import { parseKeyHashes } from '@paystub-checker/edge/key-hashes';
import { isValidTesterKey } from '@paystub-checker/edge/tester-key';
import type { ApiEvent } from './api-handler.ts';
import { logRequest, ROUTE } from './logger.ts';
import { isFromCloudFront } from './origin-check.ts';
import { createParameterReader, PARAMETER, type ReadParameter } from './parameters.ts';

const TESTER_KEY_HEADER = 'x-tester-key';

/**
 * Any failure, such as an unreachable parameter store, throws, and API Gateway answers 500. Returning false would
 * also block the request, but API Gateway would remember that refusal and lock out a valid key for five minutes.
 */
export const createAuthorizer =
  (readParameter: ReadParameter) =>
  async ({ headers, requestContext }: ApiEvent): Promise<{ readonly isAuthorized: boolean }> => {
    const startedAt = performance.now();
    const logStatus = (status: number, error?: unknown): void =>
      logRequest({
        requestId: requestContext.requestId,
        route: ROUTE.AUTHORIZER,
        status,
        latencyMilliseconds: performance.now() - startedAt,
        error,
      });

    try {
      const [originSecret, keyHashFile] = await Promise.all([
        readParameter(PARAMETER.ORIGIN_SECRET),
        readParameter(PARAMETER.KEY_HASHES),
      ]);
      const testerKey = headers[TESTER_KEY_HEADER] ?? '';
      const isAuthorized =
        isFromCloudFront(headers, originSecret) && isValidTesterKey(testerKey, parseKeyHashes(keyHashFile), createHash);
      logStatus(isAuthorized ? 200 : 403);
      return { isAuthorized };
    } catch (error) {
      logStatus(500, error ?? null);
      // Lambda logs what is thrown, so this leaves out the original error, whose message can contain input.
      // eslint-disable-next-line preserve-caught-error
      throw new Error('The authorizer failed.');
    }
  };

export const handler = createAuthorizer(createParameterReader(new SSMClient({})));
