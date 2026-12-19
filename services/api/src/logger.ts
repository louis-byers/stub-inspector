export const ROUTE = { AUTHORIZER: 'authorizer', HEALTH: 'GET /api/health' } as const;
export type Route = (typeof ROUTE)[keyof typeof ROUTE];

export interface RequestLog {
  readonly requestId: string;
  readonly route: Route;
  readonly status: number;
  readonly latencyMilliseconds: number;
  /** Only its class name is logged, because messages can contain input. */
  readonly error?: unknown;
}

const REQUEST_ID_PATTERN = /^[\w+/=-]{1,64}$/;
const CLASS_NAME_PATTERN = /^[\w$]{1,64}$/;
const UNKNOWN_ERROR_CLASS = 'UnknownError';

const errorClass = (error: unknown): string => {
  const className = error instanceof Error ? error.constructor.name : '';
  return CLASS_NAME_PATTERN.test(className) ? className : UNKNOWN_ERROR_CLASS;
};

/** The only place that writes logs. It copies known fields one by one, so nothing else can get through. */
export const logRequest = (entry: RequestLog): void => {
  const line = {
    requestId: REQUEST_ID_PATTERN.test(entry.requestId) ? entry.requestId : null,
    route: Object.values(ROUTE).find((route) => route === entry.route) ?? null,
    status: Number(entry.status),
    latencyMilliseconds: Math.round(entry.latencyMilliseconds),
    ...(entry.error === undefined ? {} : { errorClass: errorClass(entry.error) }),
  };
  console.log(JSON.stringify(line));
};
