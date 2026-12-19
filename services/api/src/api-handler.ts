import { logRequest, type Route } from './logger.ts';
import { isFromCloudFront, type RequestHeaders } from './origin-check.ts';
import { PARAMETER, type ReadParameter } from './parameters.ts';

export interface ApiEvent {
  readonly headers: RequestHeaders;
  readonly requestContext: { readonly requestId: string };
}

export interface ApiResponse {
  readonly statusCode: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

const ERROR_CODE = { FORBIDDEN: 'FORBIDDEN', INTERNAL_ERROR: 'INTERNAL_ERROR' } as const;
type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE];

const RESPONSE_HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store' };

/** Wraps every route: checks the origin secret, logs one line, and turns any error into a fixed response. */
export const createApiHandler =
  (route: Route, readParameter: ReadParameter, respond: (event: ApiEvent) => object | Promise<object>) =>
  async (event: ApiEvent): Promise<ApiResponse> => {
    const startedAt = performance.now();
    const { requestId } = event.requestContext;
    const finish = (status: number, body: object, error?: unknown): ApiResponse => {
      logRequest({ requestId, route, status, latencyMilliseconds: performance.now() - startedAt, error });
      return { statusCode: status, headers: RESPONSE_HEADERS, body: JSON.stringify(body) };
    };
    const fail = (status: number, code: ErrorCode, error?: unknown): ApiResponse =>
      finish(status, { error: { code, requestId } }, error);

    try {
      const originSecret = await readParameter(PARAMETER.ORIGIN_SECRET);
      if (!isFromCloudFront(event.headers, originSecret)) return fail(403, ERROR_CODE.FORBIDDEN);
      return finish(200, await respond(event));
    } catch (error) {
      return fail(500, ERROR_CODE.INTERNAL_ERROR, error ?? null);
    }
  };
