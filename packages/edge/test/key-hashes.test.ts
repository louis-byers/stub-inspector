import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { addKeyHash, createTesterKey, parseKeyHashes, removeKeyHash } from '../src/key-hashes.ts';

const { testerKey, keyHash } = createTesterKey('alice', Buffer.alloc(32, 255), Buffer.alloc(16, 7));

describe('createTesterKey', () => {
  it('returns <name>.<43 base64url characters> and a salted hash of the secret', () => {
    expect(testerKey).toMatch(/^alice\.[A-Za-z0-9_-]{43}$/);
    const secret = testerKey.slice('alice.'.length);
    expect(keyHash.secretHash).toBe(createHash('sha256').update(keyHash.salt + secret).digest('hex'));
    expect(JSON.stringify(keyHash)).not.toContain(secret);
  });

  it.each(['', 'Alice', 'a.b', '../x', 'a b', 'a'.repeat(33)])('refuses the name %j', (keyId) => {
    expect(() => createTesterKey(keyId, Buffer.alloc(32), Buffer.alloc(16))).toThrow('key name');
  });
});

describe('the hash list', () => {
  it('adds and removes without changing the original list', () => {
    const originalList = Object.freeze([keyHash]);
    const extendedList = addKeyHash(originalList, { ...keyHash, keyId: 'bob' });
    expect(extendedList.map(({ keyId }) => keyId)).toEqual(['alice', 'bob']);
    expect(removeKeyHash(extendedList, 'alice').map(({ keyId }) => keyId)).toEqual(['bob']);
    expect(originalList).toEqual([keyHash]);
  });

  it('refuses a duplicate name and an unknown name', () => {
    expect(() => addKeyHash([keyHash], keyHash)).toThrow('already exists');
    expect(() => removeKeyHash([keyHash], 'bob')).toThrow('no key called');
  });

  it('round-trips through the file format', () => {
    expect(parseKeyHashes(JSON.stringify([keyHash]))).toEqual([keyHash]);
    expect(parseKeyHashes('[]')).toEqual([]);
  });

  it.each([
    'null', '{}', '[null]', '[1]', '[{}]', 'not json',
    JSON.stringify([{ ...keyHash, keyId: '"];evil();//' }]),
    JSON.stringify([{ ...keyHash, salt: 'short' }]),
    JSON.stringify([{ ...keyHash, secretHash: keyHash.secretHash.toUpperCase() }]),
  ])('refuses the malformed file %s', (fileText) => {
    expect(() => parseKeyHashes(fileText)).toThrow();
  });

  it('drops any other field, such as a plain key', () => {
    expect(parseKeyHashes(JSON.stringify([{ ...keyHash, testerKey }]))).toEqual([keyHash]);
  });
});
