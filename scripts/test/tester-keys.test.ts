import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const REPOSITORY = join(import.meta.dirname, '..', '..');
const PERMISSION_BITS = 0o777;

// The scripts keep keys next to themselves, so the tests run a copy and never touch the owner's real keys.
describe('tester key scripts', () => {
  let copyDirectory = '';
  const keyFile = (fileName: string): string => join(copyDirectory, '.tester-keys', fileName);
  const runScript = (...scriptArguments: readonly string[]): string =>
    execFileSync('node', [join(copyDirectory, 'scripts', 'tester-keys.ts'), ...scriptArguments], {
      encoding: 'utf8',
      stdio: 'pipe',
    });

  beforeEach(() => {
    copyDirectory = mkdtempSync(join(tmpdir(), 'tester-keys-'));
    ['package.json', 'scripts/tester-keys.ts', 'scripts/key-files.ts', 'packages/edge/src'].forEach((path) =>
      cpSync(join(REPOSITORY, path), join(copyDirectory, path), { recursive: true }),
    );
  });
  afterEach(() => rmSync(copyDirectory, { recursive: true }));

  it('creates and revokes a key', () => {
    runScript('create', 'alice');
    expect(readFileSync(keyFile('alice.key'), 'utf8')).toMatch(/^alice\./);
    runScript('revoke', 'alice');
    expect(existsSync(keyFile('alice.key'))).toBe(false);
    expect(readFileSync(keyFile('hashes.json'), 'utf8')).toBe('[]\n');
  });

  it('finishes an interrupted revoke when run again', () => {
    runScript('create', 'alice');
    // A directory in the way makes the save fail partway through the revoke.
    cpSync(join(copyDirectory, 'scripts'), keyFile('hashes.json.new'), { recursive: true });
    expect(() => runScript('revoke', 'alice')).toThrow();
    expect(existsSync(keyFile('alice.key'))).toBe(false);
    rmSync(keyFile('hashes.json.new'), { recursive: true });
    runScript('revoke', 'alice');
    expect(readFileSync(keyFile('hashes.json'), 'utf8')).toBe('[]\n');
  });

  it('replaces files that were readable by others with private ones', () => {
    runScript('create', 'alice');
    chmodSync(keyFile('hashes.json'), 0o644);
    writeFileSync(keyFile('hashes.json.new'), 'left over from a crash', { mode: 0o644 });
    runScript('create', 'bob');
    expect(statSync(keyFile('hashes.json')).mode & PERMISSION_BITS).toBe(0o600);
    expect(JSON.parse(readFileSync(keyFile('hashes.json'), 'utf8'))).toHaveLength(2);
  });
});
