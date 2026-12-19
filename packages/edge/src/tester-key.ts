// The one key check, used by the edge function and the API's authorizer. build.ts copies this file into the
// edge function, so it follows the runtime limits listed in viewer-request.ts and has no import statements.

const TESTER_KEY_PATTERN = /^([a-z0-9-]{1,32})\.([A-Za-z0-9_-]{43})$/;

export function isValidTesterKey(
  candidateKey: string,
  keyHashes: readonly import('./key-hashes.ts').TesterKeyHash[],
  createHash: typeof import('node:crypto').createHash,
): boolean {
  const keyParts = TESTER_KEY_PATTERN.exec(candidateKey);
  if (!keyParts) return false;
  const storedKey = keyHashes.find((keyHash) => keyHash.keyId === keyParts[1]);
  if (!storedKey) return false;
  const candidateHash = createHash('sha256').update(storedKey.salt + keyParts[2]).digest('hex');
  return candidateHash === storedKey.secretHash;
}
