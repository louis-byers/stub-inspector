// Runs in CloudFront Functions runtime 2.0: no for-of, destructuring, array spread or classes.

const TESTER_KEY_COOKIE = '__Host-pc_key';
const TESTER_KEY_COOKIE_ATTRIBUTES = 'Secure; HttpOnly; SameSite=Strict; Path=/';
const TESTER_KEY_HEADER = 'x-tester-key';
const KEY_REQUIRED_CODE = 'KEY_REQUIRED';

const HOME_PATH = '/';
const GATE_PATH = '/gate/';
const GATE_DOCUMENT_PATH = '/gate/index.html';
const GATE_SESSION_PATH = '/gate/session';
// Compared exactly with the raw path, so an encoded or unusual spelling needs a key.
const PATHS_OPEN_WITHOUT_KEY = [GATE_PATH, '/gate/gate.js', '/gate/gate.css', '/robots.txt'];
// Encoded characters, backslashes, double slashes and dot segments. CloudFront tidies these before it picks the
// origin but then sends the raw path, so the two could disagree. No real path contains any of them.
const UNUSUAL_PATH_PATTERN = /%|\\|\/\/|\/\.\.?(\/|$)/;

function isApiPath(uri: string): boolean {
  return uri === '/api' || uri.startsWith('/api/');
}

/** Duplicates are refused, because it would be unclear which one was checked. */
function singleValue(entry: EdgeValue | undefined): string {
  return entry && !entry.multiValue ? entry.value : '';
}

function isCurrentTesterKey(candidateKey: string): boolean {
  return isValidTesterKey(candidateKey, TESTER_KEY_HASHES, nodeCrypto.createHash);
}

/** Responses made here skip the viewer-response function, so they carry their own security headers. */
function edgeResponse(statusCode: number, extraHeaders: EdgeValues): EdgeResponse {
  return {
    statusCode: statusCode,
    headers: { ...SECURITY_HEADERS, 'cache-control': { value: 'no-store' }, ...extraHeaders },
  };
}

function redirectTo(path: string): EdgeResponse {
  return edgeResponse(302, { location: { value: path } });
}

function keyRequired(requestId: string): EdgeResponse {
  return {
    ...edgeResponse(401, { 'content-type': { value: 'application/json' } }),
    body: JSON.stringify({ error: { code: KEY_REQUIRED_CODE, requestId: requestId } }),
  };
}

function startSession(event: ViewerRequestEvent): EdgeResponse {
  const submittedKey = singleValue(event.request.headers[TESTER_KEY_HEADER]);
  if (!isCurrentTesterKey(submittedKey)) return keyRequired(event.context.requestId);
  return {
    ...edgeResponse(204, {}),
    cookies: { [TESTER_KEY_COOKIE]: { value: submittedKey, attributes: TESTER_KEY_COOKIE_ATTRIBUTES } },
  };
}

/**
 * Drops all cookies and any x-tester-key the client sent. Only a key checked here is passed on.
 * Every forwarded request goes through here, so an unusual path never reaches an origin.
 */
function forwardedRequest(request: EdgeRequest, uri: string, verifiedKey: string | null): EdgeRequest | EdgeResponse {
  if (UNUSUAL_PATH_PATTERN.exec(uri)) return edgeResponse(404, {});
  const headers: Record<string, EdgeValue> = {};
  Object.entries(request.headers).forEach((header) => {
    if (header[0] !== TESTER_KEY_HEADER) headers[header[0]] = header[1];
  });
  if (verifiedKey !== null) headers[TESTER_KEY_HEADER] = { value: verifiedKey };
  return { ...request, uri: uri, headers: headers, cookies: {} };
}

function handleViewerRequest(event: ViewerRequestEvent): EdgeRequest | EdgeResponse {
  const request = event.request;
  const uri = request.uri;

  if (!IS_GATE_ACTIVE) {
    return uri.startsWith(GATE_PATH) ? redirectTo(HOME_PATH) : forwardedRequest(request, uri, null);
  }
  if (uri === GATE_SESSION_PATH) return startSession(event);
  if (PATHS_OPEN_WITHOUT_KEY.includes(uri)) {
    return forwardedRequest(request, uri === GATE_PATH ? GATE_DOCUMENT_PATH : uri, null);
  }

  const cookieKey = singleValue(request.cookies[TESTER_KEY_COOKIE]);
  if (isCurrentTesterKey(cookieKey)) return forwardedRequest(request, uri, cookieKey);
  return isApiPath(uri) ? keyRequired(event.context.requestId) : redirectTo(GATE_PATH);
}
