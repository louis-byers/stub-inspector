import { createHash } from 'node:crypto';
import { SSMClient } from '@aws-sdk/client-ssm';
import { parseKeyHashes } from '@paystub-checker/edge/key-hashes';
import { isValidTesterKey } from '@paystub-checker/edge/tester-key';
import type { ApiEvent } from './api-handler.ts';
import { logRequest, ROUTE } from './logger.ts';
import { isFromCloudFront } from './origin-check.ts';
import { createParameterReader, PARAMETER, type ReadParameter } from './parameters.ts';

const TESTER_KEY_HEADER = 'x-tester-key';

/** Any failure, such as an unreachable parameter store, refuses the request. */
export const createAuthorizer =
  (readParameter: ReadParameter) =>
  async ({ headers, requestContext }: ApiEvent): Promise<{ readonly isAuthorized: boolean }> => {
    const startedAt = performance.now();
    const decide = (isAuthorized: boolean, error?: unknown): { readonly isAuthorized: boolean } => {
      logRequest({
        requestId: requestContext.requestId,
        route: ROUTE.AUTHORIZER,
        status: isAuthorized ? 200 : 403,
        latencyMilliseconds: performance.now() - startedAt,
        error,
      });
      return { isAuthorized };
    };

    try {
      const [originSecret, keyHashFile] = await Promise.all([
        readParameter(PARAMETER.ORIGIN_SECRET),
        readParameter(PARAMETER.KEY_HASHES),
      ]);
      const testerKey = headers[TESTER_KEY_HEADER] ?? '';
      return decide(
        isFromCloudFront(headers, originSecret) && isValidTesterKey(testerKey, parseKeyHashes(keyHashFile), createHash),
      );
    } catch (error) {
      return decide(false, error ?? null);
    }
  };

export const handler = createAuthorizer(createParameterReader(new SSMClient({})));
