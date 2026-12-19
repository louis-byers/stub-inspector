// Usage: node scripts/tester-keys.ts create|revoke <key-name>
import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { addKeyHash, createTesterKey, removeKeyHash } from '../packages/edge/src/key-hashes.ts';
import { plainKeyPath, readKeyHashes, writeKeyHashes, writePlainKey } from './key-files.ts';

const COMMAND = { CREATE: 'create', REVOKE: 'revoke' } as const;
const SECRET_BYTES = 32;
const SALT_BYTES = 16;

const createKey = (keyId: string): void => {
  const { testerKey, keyHash } = createTesterKey(keyId, randomBytes(SECRET_BYTES), randomBytes(SALT_BYTES));
  const updatedKeyHashes = addKeyHash(readKeyHashes(), keyHash);
  writePlainKey(keyId, testerKey);
  writeKeyHashes(updatedKeyHashes);
  console.log(`Key written to ${plainKeyPath(keyId)}. It works after the next "make deploy".`);
};

const revokeKey = (keyId: string): void => {
  const remainingKeyHashes = removeKeyHash(readKeyHashes(), keyId);
  // The key file goes first, so an interrupted revoke can be finished by running it again.
  rmSync(plainKeyPath(keyId), { force: true });
  writeKeyHashes(remainingKeyHashes);
  console.log(`Key "${keyId}" removed. It stops working after the next "make deploy".`);
};

const [command, keyId = ''] = process.argv.slice(2);
if (command === COMMAND.CREATE) createKey(keyId);
else if (command === COMMAND.REVOKE) revokeKey(keyId);
else throw new Error('Usage: node scripts/tester-keys.ts create|revoke <key-name>');
