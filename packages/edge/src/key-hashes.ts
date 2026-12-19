import { createHash } from 'node:crypto';

export interface TesterKeyHash {
  readonly keyId: string;
  readonly salt: string;
  readonly secretHash: string;
}

const KEY_ID_PATTERN = /^[a-z0-9-]{1,32}$/;
const SALT_PATTERN = /^[0-9a-f]{32}$/;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

const isTesterKeyHash = (candidate: unknown): candidate is TesterKeyHash => {
  const { keyId, salt, secretHash } = (candidate ?? {}) as Partial<Record<keyof TesterKeyHash, unknown>>;
  return (
    typeof keyId === 'string' && KEY_ID_PATTERN.test(keyId) &&
    typeof salt === 'string' && SALT_PATTERN.test(salt) &&
    typeof secretHash === 'string' && SHA256_HEX_PATTERN.test(secretHash)
  );
};

/** Strict, because the result is written into the code of the edge function. */
export const parseKeyHashes = (hashFileText: string): readonly TesterKeyHash[] => {
  const parsedFile: unknown = JSON.parse(hashFileText);
  if (!Array.isArray(parsedFile) || !parsedFile.every(isTesterKeyHash)) {
    throw new Error('The tester key hash file is malformed.');
  }
  return parsedFile.map(({ keyId, salt, secretHash }) => ({ keyId, salt, secretHash }));
};

export const createTesterKey = (
  keyId: string,
  secretBytes: Buffer,
  saltBytes: Buffer,
): { readonly testerKey: string; readonly keyHash: TesterKeyHash } => {
  if (!KEY_ID_PATTERN.test(keyId)) {
    throw new Error('A key name is 1 to 32 lowercase letters, digits or hyphens.');
  }
  const secret = secretBytes.toString('base64url');
  const salt = saltBytes.toString('hex');
  const secretHash = createHash('sha256').update(salt + secret).digest('hex');
  return { testerKey: `${keyId}.${secret}`, keyHash: { keyId, salt, secretHash } };
};

export const addKeyHash = (
  keyHashes: readonly TesterKeyHash[],
  newKeyHash: TesterKeyHash,
): readonly TesterKeyHash[] => {
  if (keyHashes.some(({ keyId }) => keyId === newKeyHash.keyId)) {
    throw new Error(`Key "${newKeyHash.keyId}" already exists. Revoke it first.`);
  }
  return [...keyHashes, newKeyHash];
};

export const removeKeyHash = (
  keyHashes: readonly TesterKeyHash[],
  revokedKeyId: string,
): readonly TesterKeyHash[] => {
  const remainingKeyHashes = keyHashes.filter(({ keyId }) => keyId !== revokedKeyId);
  if (remainingKeyHashes.length === keyHashes.length) {
    throw new Error(`There is no key called "${revokedKeyId}".`);
  }
  return remainingKeyHashes;
};
