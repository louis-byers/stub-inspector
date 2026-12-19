export const ACCESS_MODE = { PRIVATE: 'private', PUBLIC: 'public' } as const;
export type AccessMode = (typeof ACCESS_MODE)[keyof typeof ACCESS_MODE];

export type HeaderMap = Readonly<Record<string, { readonly value: string }>>;

/** The policy for the HTML <meta> tag, where browsers ignore frame-ancestors. */
export const META_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const ALWAYS_SENT_HEADERS: HeaderMap = {
  'content-security-policy': { value: `${META_CONTENT_SECURITY_POLICY}; frame-ancestors 'none'` },
  'strict-transport-security': { value: 'max-age=31536000' },
  'x-content-type-options': { value: 'nosniff' },
  'x-frame-options': { value: 'DENY' },
  'referrer-policy': { value: 'no-referrer' },
  // Browsers must recheck with the edge, so a revoked key also loses pages it has already loaded.
  'cache-control': { value: 'no-cache' },
};

export const securityHeaders = (accessMode: AccessMode): HeaderMap =>
  accessMode === ACCESS_MODE.PRIVATE
    ? { ...ALWAYS_SENT_HEADERS, 'x-robots-tag': { value: 'noindex' } }
    : ALWAYS_SENT_HEADERS;
