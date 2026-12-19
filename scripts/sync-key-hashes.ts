// Usage: node scripts/sync-key-hashes.ts
// Replaces the API's whole list of key hashes, so a revoked key is gone in the same write. The deploy script
// runs it, and supplies AWS_REGION.
import { PutParameterCommand, SSMClient } from '@aws-sdk/client-ssm';
import { PARAMETER } from '../services/api/src/parameters.ts';
import { readKeyHashes } from './key-files.ts';

const keyHashes = readKeyHashes();
await new SSMClient({}).send(
  new PutParameterCommand({
    Name: PARAMETER.KEY_HASHES,
    Value: JSON.stringify(keyHashes),
    Type: 'SecureString',
    Overwrite: true,
  }),
);
console.log(`The API's key list now has ${keyHashes.length} tester key(s).`);
