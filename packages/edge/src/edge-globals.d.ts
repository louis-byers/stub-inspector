// Types for the edge function scripts. Constants marked "built in" are added by build.ts.

interface EdgeValue {
  readonly value: string;
  readonly multiValue?: readonly { readonly value: string }[];
}

type EdgeValues = Readonly<Record<string, EdgeValue>>;

interface EdgeRequest {
  readonly method: string;
  readonly uri: string;
  readonly querystring: EdgeValues;
  readonly headers: EdgeValues;
  readonly cookies: EdgeValues;
}

interface EdgeResponse {
  readonly statusCode: number;
  readonly headers: EdgeValues;
  readonly cookies?: Readonly<Record<string, { readonly value: string; readonly attributes: string }>>;
  readonly body?: string;
}

interface ViewerRequestEvent {
  readonly context: { readonly requestId: string };
  readonly request: EdgeRequest;
}

interface ViewerResponseEvent {
  readonly response: EdgeResponse;
}

/** Built in. */
declare const nodeCrypto: typeof import('node:crypto');
/** Built in. */
declare const isValidTesterKey: typeof import('./tester-key.ts').isValidTesterKey;
/** Built in: false in public mode. */
declare const IS_GATE_ACTIVE: boolean;
/** Built in. */
declare const SECURITY_HEADERS: EdgeValues;
/** Built in. */
declare const TESTER_KEY_HASHES: readonly import('./key-hashes.ts').TesterKeyHash[];
