import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseKeyHashes, type TesterKeyHash } from '../packages/edge/src/key-hashes.ts';

const KEY_DIRECTORY = join(import.meta.dirname, '..', '.tester-keys');
const HASH_FILE = join(KEY_DIRECTORY, 'hashes.json');
const OWNER_ONLY_DIRECTORY = 0o700;
const OWNER_ONLY_FILE = 0o600;

export const plainKeyPath = (keyId: string): string => join(KEY_DIRECTORY, `${keyId}.key`);

export const readKeyHashes = (): readonly TesterKeyHash[] =>
  existsSync(HASH_FILE) ? parseKeyHashes(readFileSync(HASH_FILE, 'utf8')) : [];

const writePrivateFile = (path: string, contents: string): void => {
  mkdirSync(KEY_DIRECTORY, { recursive: true, mode: OWNER_ONLY_DIRECTORY });
  writeFileSync(path, contents, { mode: OWNER_ONLY_FILE });
};

export const writeKeyHashes = (keyHashes: readonly TesterKeyHash[]): void =>
  writePrivateFile(HASH_FILE, `${JSON.stringify(keyHashes, null, 2)}\n`);

export const writePlainKey = (keyId: string, testerKey: string): void =>
  writePrivateFile(plainKeyPath(keyId), `${testerKey}\n`);
