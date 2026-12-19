import { createHash, timingSafeEqual } from 'node:crypto';

export type RequestHeaders = Readonly<Record<string, string | undefined>>;

const ORIGIN_SECRET_HEADER = 'x-origin-verify';

const sha256 = (text: string): Buffer => createHash('sha256').update(text).digest();

/** Hashing first gives both sides the same length, which timingSafeEqual requires. */
export const isFromCloudFront = (headers: RequestHeaders, originSecret: string): boolean =>
  timingSafeEqual(sha256(headers[ORIGIN_SECRET_HEADER] ?? ''), sha256(originSecret));
