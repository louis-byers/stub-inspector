import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { compileViewerRequest, compileViewerResponse } from '../src/build.ts';
import { addKeyHash, createTesterKey, removeKeyHash } from '../src/key-hashes.ts';
import { ACCESS_MODE } from '../src/security-headers.ts';
import { loadEdgeFunction, readEdgeSource } from './load-edge-function.ts';

const viewerRequestSource = readEdgeSource('viewer-request.ts');
const viewerResponseSource = readEdgeSource('viewer-response.ts');

const alice = createTesterKey('alice', Buffer.alloc(32, 1), Buffer.alloc(16, 2));
const bob = createTesterKey('bob', Buffer.alloc(32, 3), Buffer.alloc(16, 4));
const bothKeyHashes = addKeyHash([alice.keyHash], bob.keyHash);

const COOKIE = '__Host-pc_key';
const KEY_HEADER = 'x-tester-key';

type HandlerResult = Partial<EdgeRequest> & Partial<EdgeResponse>;
const privateCode = compileViewerRequest(viewerRequestSource, ACCESS_MODE.PRIVATE, bothKeyHashes);
const publicCode = compileViewerRequest(viewerRequestSource, ACCESS_MODE.PUBLIC, bothKeyHashes);
const privateGate = loadEdgeFunction<ViewerRequestEvent, HandlerResult>(privateCode);
const publicGate = loadEdgeFunction<ViewerRequestEvent, HandlerResult>(publicCode);

const eventFor = (uri: string, headers: EdgeValues = {}, cookies: EdgeValues = {}): ViewerRequestEvent => ({
  context: { requestId: 'request-1' },
  request: { method: 'GET', uri, querystring: {}, headers, cookies },
});
const keyCookie = (testerKey: string): EdgeValues => ({ [COOKIE]: { value: testerKey } });
const keyHeader = (testerKey: string): EdgeValues => ({ [KEY_HEADER]: { value: testerKey } });

const expectRedirectToGate = (result: HandlerResult): void => {
  expect(result.statusCode).toBe(302);
  expect(result.headers?.location).toEqual({ value: '/gate/' });
};
const expectKeyRequired = (result: HandlerResult): void => {
  expect(result.statusCode).toBe(401);
  expect(result.cookies).toBeUndefined();
  expect(JSON.parse(result.body ?? '')).toEqual({ error: { code: 'KEY_REQUIRED', requestId: 'request-1' } });
};
const expectPrivateSecurityHeaders = (headers: EdgeValues | undefined): void => {
  expect(headers).toMatchObject({
    'strict-transport-security': { value: 'max-age=31536000' },
    'x-content-type-options': { value: 'nosniff' },
    'x-frame-options': { value: 'DENY' },
    'referrer-policy': { value: 'no-referrer' },
    'x-robots-tag': { value: 'noindex' },
  });
  expect(headers?.['content-security-policy']?.value).toBe(
    "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self'; " +
      "connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  );
};

const INVALID_KEYS = {
  'wrong secret': `alice.${'A'.repeat(43)}`,
  "another tester's secret": `alice.${bob.testerKey.split('.')[1]}`,
  'unknown key name': `carol.${alice.testerKey.split('.')[1]}`,
  'name inherited by every object': `constructor.${'A'.repeat(43)}`,
  'empty': '',
  'no secret': 'alice.',
  'no name': `.${alice.testerKey.split('.')[1]}`,
  'no dot': alice.testerKey.replace('.', ''),
  'uppercase name': alice.testerKey.replace('alice', 'ALICE'),
  'secret one character short': alice.testerKey.slice(0, -1),
  'trailing character': `${alice.testerKey}A`,
  'trailing newline': `${alice.testerKey}\n`,
  'surrounding spaces': ` ${alice.testerKey} `,
  'two keys joined by a comma': `${alice.testerKey}, ${alice.testerKey}`,
  'the stored hash itself': `alice.${alice.keyHash.secretHash}`,
  'very long': `alice.${'A'.repeat(8000)}`,
};

// CloudFront could tidy any of these into a path that belongs to another origin.
const UNUSUAL_PATHS = [
  '/x/../api/health', '/gate/../api/health', '/./api/health', '/api/..', '/api/../index.html', '/api/.', '//api/health',
  '/api//health', '/%61pi/health', '/api%2Fhealth', '/api/%68ealth', '/x/%2e%2e/api/health', '/x/..%2fapi/health',
  '/%2561pi/health', '/x\\..\\api/health', '/gate/../gate/session',
];

describe('private mode: paths open without a key', () => {
  it.each([
    ['/gate/', '/gate/index.html'],
    ['/gate/gate.js', '/gate/gate.js'],
    ['/gate/gate.css', '/gate/gate.css'],
    ['/robots.txt', '/robots.txt'],
  ])('serves %s as %s and drops any client key', (uri, forwardedUri) => {
    const result = privateGate(eventFor(uri, keyHeader('forged'), keyCookie('forged')));
    expect(result.statusCode).toBeUndefined();
    expect(result).toMatchObject({ method: 'GET', uri: forwardedUri, headers: {}, cookies: {} });
    expect(result.headers).not.toHaveProperty(KEY_HEADER);
  });
});

describe('private mode: everything else needs a key', () => {
  const SITE_PATHS = [
    '/', '/index.html', '/assets/index-abc.js', '/favicon.ico', '/gate', '/gate/index.html', '/gate/other',
    '/gate/session/', '/gate/SESSION', '/GATE/', '/ROBOTS.TXT', '/robots.txt/', '//', '//index.html',
    '//gate/', '/gate//', '/gate/../index.html', '/gate/./gate.js', '/gate/%2e%2e/index.html',
    '/gate%2Fgate.js', '/%67ate/', '/%69ndex.html', '/robots.txt%00', '/gate/;/index.html', '/%',
    '/gate/..%2findex.html', '/gate/\\..\\index.html', '', '/é',
  ];
  it.each(SITE_PATHS)('redirects %j to the gate', (uri) => {
    expectRedirectToGate(privateGate(eventFor(uri)));
  });

  it.each(['/api', '/api/', '/api/health', '/api/../index.html', '/api/%2e%2e/index.html'])(
    'answers %s with 401',
    (uri) => expectKeyRequired(privateGate(eventFor(uri))),
  );

  it.each(['//api/health', '/API/health', '/%61pi/health', '/api%2Fhealth', '/x/../api/health', '/apis'])(
    'never forwards the odd API path %s',
    (uri) => expectRedirectToGate(privateGate(eventFor(uri))),
  );

  it.each(UNUSUAL_PATHS)('never forwards the unusual path %s, even with a valid key', (uri) => {
    const result = privateGate(eventFor(uri, {}, keyCookie(alice.testerKey)));
    expect(result.statusCode).toBe(404);
    expect(result).not.toHaveProperty('uri');
    expect(JSON.stringify(result)).not.toContain(alice.testerKey);
    expect([302, 401]).toContain(privateGate(eventFor(uri)).statusCode);
  });

  it.each(Object.entries(INVALID_KEYS))('refuses a cookie with: %s', (_description, testerKey) => {
    expectRedirectToGate(privateGate(eventFor('/', {}, keyCookie(testerKey))));
    expectKeyRequired(privateGate(eventFor('/api/health', {}, keyCookie(testerKey))));
  });

  it('does not accept a valid key in the header instead of the cookie', () => {
    expectRedirectToGate(privateGate(eventFor('/', keyHeader(alice.testerKey))));
    expectKeyRequired(privateGate(eventFor('/api/health', keyHeader(alice.testerKey))));
  });

  it('refuses duplicate cookies, even if one or both are valid', () => {
    const duplicates = (firstKey: string, secondKey: string): EdgeValues => ({
      [COOKIE]: { value: firstKey, multiValue: [{ value: firstKey }, { value: secondKey }] },
    });
    expectRedirectToGate(privateGate(eventFor('/', {}, duplicates(alice.testerKey, 'forged'))));
    expectRedirectToGate(privateGate(eventFor('/', {}, duplicates('forged', alice.testerKey))));
    expectRedirectToGate(privateGate(eventFor('/', {}, duplicates(alice.testerKey, bob.testerKey))));
  });

  it.each(['/', '/assets/index-abc.js', '/api/health'])('forwards %s with a valid cookie', (uri) => {
    const result = privateGate(eventFor(uri, { accept: { value: '*/*' } }, keyCookie(bob.testerKey)));
    expect(result.statusCode).toBeUndefined();
    expect(result.uri).toBe(uri);
    expect(result.headers).toEqual({ accept: { value: '*/*' }, [KEY_HEADER]: { value: bob.testerKey } });
    expect(result.cookies).toEqual({});
  });

  it('overwrites a forged x-tester-key, including duplicates', () => {
    const forgedHeaders = { [KEY_HEADER]: { value: 'forged', multiValue: [{ value: 'forged' }, { value: 'again' }] } };
    const result = privateGate(eventFor('/api/health', forgedHeaders, keyCookie(alice.testerKey)));
    expect(result.headers?.[KEY_HEADER]).toEqual({ value: alice.testerKey });
  });
});

describe('/gate/session', () => {
  it('sets a locked-down session cookie for a valid key', () => {
    const result = privateGate(eventFor('/gate/session', keyHeader(alice.testerKey)));
    expect(result.statusCode).toBe(204);
    expect(result.cookies).toEqual({
      [COOKIE]: { value: alice.testerKey, attributes: 'Secure; HttpOnly; SameSite=Strict; Path=/' },
    });
    expect(result.headers?.['cache-control']).toEqual({ value: 'no-store' });
  });

  it.each(Object.entries(INVALID_KEYS))('refuses: %s', (_description, testerKey) => {
    expectKeyRequired(privateGate(eventFor('/gate/session', keyHeader(testerKey))));
  });

  it('refuses a missing header, a duplicate header, and a key sent only as a cookie', () => {
    const duplicateHeader = {
      [KEY_HEADER]: { value: alice.testerKey, multiValue: [{ value: alice.testerKey }, { value: 'x' }] },
    };
    expectKeyRequired(privateGate(eventFor('/gate/session')));
    expectKeyRequired(privateGate(eventFor('/gate/session', duplicateHeader)));
    expectKeyRequired(privateGate(eventFor('/gate/session', {}, keyCookie(alice.testerKey))));
  });
});

describe('revocation', () => {
  it('refuses a key once its hash is removed, and leaves other keys working', () => {
    const remainingHashes = removeKeyHash(bothKeyHashes, 'alice');
    const gateAfterRevoking = loadEdgeFunction<ViewerRequestEvent, HandlerResult>(
      compileViewerRequest(viewerRequestSource, ACCESS_MODE.PRIVATE, remainingHashes),
    );
    expectRedirectToGate(gateAfterRevoking(eventFor('/', {}, keyCookie(alice.testerKey))));
    expectKeyRequired(gateAfterRevoking(eventFor('/gate/session', keyHeader(alice.testerKey))));
    expect(gateAfterRevoking(eventFor('/', {}, keyCookie(bob.testerKey))).uri).toBe('/');
  });

  it('lets nobody in when there are no keys', () => {
    const gateWithoutKeys = loadEdgeFunction<ViewerRequestEvent, HandlerResult>(
      compileViewerRequest(viewerRequestSource, ACCESS_MODE.PRIVATE, []),
    );
    expectRedirectToGate(gateWithoutKeys(eventFor('/', {}, keyCookie(alice.testerKey))));
  });
});

describe('public mode', () => {
  it.each(['/', '/index.html', '/api/health', '/robots.txt'])('forwards %s without a key', (uri) => {
    const result = publicGate(eventFor(uri, keyHeader('forged'), keyCookie('forged')));
    expect(result).toMatchObject({ uri, cookies: {} });
    expect(result.headers).toEqual({});
  });

  it.each(UNUSUAL_PATHS)('does not forward the unusual path %s', (uri) => {
    expect([302, 404]).toContain(publicGate(eventFor(uri)).statusCode);
  });

  it.each(['/.well-known/security.txt', '/assets/a..b.js', '/...'])('still forwards %s', (uri) => {
    expect(publicGate(eventFor(uri)).uri).toBe(uri);
  });

  it.each(['/gate/', '/gate/session'])('retires %s', (uri) => {
    const result = publicGate(eventFor(uri, keyHeader(alice.testerKey)));
    expect(result.statusCode).toBe(302);
    expect(result.headers?.location).toEqual({ value: '/' });
    expect(result.cookies).toBeUndefined();
    expect(result.headers).not.toHaveProperty('x-robots-tag');
  });

  it('contains no key hashes', () => {
    expect(publicCode).not.toContain(alice.keyHash.secretHash);
  });
});

describe('security headers', () => {
  it('are on every response the gate makes itself', () => {
    const gateResponses = [
      privateGate(eventFor('/')),
      privateGate(eventFor('/api/health')),
      privateGate(eventFor('/gate/session')),
      privateGate(eventFor('/gate/session', keyHeader(alice.testerKey))),
    ];
    gateResponses.forEach(({ headers }) => {
      expectPrivateSecurityHeaders(headers);
      expect(headers?.['cache-control']).toEqual({ value: 'no-store' });
    });
  });

  const originResponse: ViewerResponseEvent = {
    response: {
      statusCode: 200,
      headers: { 'content-type': { value: 'text/html' }, 'x-frame-options': { value: 'ALLOWALL' } },
    },
  };
  it('keeps the cache rule that the API sends', () => {
    const apiResponse = { response: { ...originResponse.response, headers: { 'cache-control': { value: 'no-store' } } } };
    expect(viewerResponseFor(ACCESS_MODE.PRIVATE)(apiResponse).headers['cache-control']).toEqual({ value: 'no-store' });
  });

  const viewerResponseFor = (accessMode: 'private' | 'public') =>
    loadEdgeFunction<ViewerResponseEvent, EdgeResponse>(compileViewerResponse(viewerResponseSource, accessMode));

  it('are added to origin responses, which otherwise stay as they were', () => {
    const { statusCode, headers } = viewerResponseFor(ACCESS_MODE.PRIVATE)(originResponse);
    expect(statusCode).toBe(200);
    expect(headers['content-type']).toEqual({ value: 'text/html' });
    expect(headers['cache-control']).toEqual({ value: 'no-cache' });
    expectPrivateSecurityHeaders(headers);
  });

  it('drop only noindex in public mode', () => {
    const { headers } = viewerResponseFor(ACCESS_MODE.PUBLIC)(originResponse);
    expect(headers).not.toHaveProperty('x-robots-tag');
    expect(headers['x-frame-options']).toEqual({ value: 'DENY' });
  });
});

describe('CloudFront Functions limits', () => {
  const UNSUPPORTED_SYNTAX = [
    ts.SyntaxKind.ForOfStatement, ts.SyntaxKind.ClassDeclaration, ts.SyntaxKind.ClassExpression,
    ts.SyntaxKind.SpreadElement, ts.SyntaxKind.SpreadAssignment, ts.SyntaxKind.ObjectBindingPattern,
    ts.SyntaxKind.ArrayBindingPattern, ts.SyntaxKind.QuestionDotToken, ts.SyntaxKind.YieldExpression,
    ts.SyntaxKind.ExportKeyword, ts.SyntaxKind.ImportDeclaration,
  ];
  // Every method the functions call. All are in AWS's runtime 2.0 feature list.
  const DOCUMENTED_METHODS = [
    'assign', 'createHash', 'digest', 'entries', 'exec', 'find', 'forEach', 'includes', 'startsWith', 'stringify', 'update',
  ];
  const nodesIn = (node: ts.Node): readonly ts.Node[] => [node, ...node.getChildren().flatMap(nodesIn)];
  const deployedCode = [privateCode, publicCode, compileViewerResponse(viewerResponseSource, ACCESS_MODE.PRIVATE)];

  it.each(deployedCode)('uses only supported syntax and methods', (functionCode) => {
    const nodes = nodesIn(ts.createSourceFile('function.js', functionCode, ts.ScriptTarget.ES2023, true));
    expect(nodes.filter(({ kind }) => UNSUPPORTED_SYNTAX.includes(kind))).toEqual([]);
    const calledMethods = nodes.flatMap((node) =>
      ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) ? [node.expression.name.text] : [],
    );
    expect(calledMethods.filter((method) => !DOCUMENTED_METHODS.includes(method))).toEqual([]);
  });

  it('fits in 10 KB with 20 testers, and refuses to build when it does not', () => {
    const keyHashes = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ ...alice.keyHash, keyId: `tester-${index}` }));
    const codeForTwenty = compileViewerRequest(viewerRequestSource, ACCESS_MODE.PRIVATE, keyHashes(20));
    expect(Buffer.byteLength(codeForTwenty)).toBeLessThanOrEqual(10_240);
    expect(() => compileViewerRequest(viewerRequestSource, ACCESS_MODE.PRIVATE, keyHashes(80))).toThrow('10 KB');
  });
});
