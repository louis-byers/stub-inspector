import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compileViewerRequest, compileViewerResponse } from '../packages/edge/src/build.ts';
import { ACCESS_MODE } from '../packages/edge/src/security-headers.ts';
import { readKeyHashes } from './key-files.ts';

const EDGE_PACKAGE = join(import.meta.dirname, '..', 'packages', 'edge');
const OUTPUT_DIRECTORY = join(EDGE_PACKAGE, 'dist');

const viewerRequestSource = readFileSync(join(EDGE_PACKAGE, 'src', 'viewer-request.ts'), 'utf8');
const viewerResponseSource = readFileSync(join(EDGE_PACKAGE, 'src', 'viewer-response.ts'), 'utf8');
const keyHashes = readKeyHashes();

mkdirSync(OUTPUT_DIRECTORY, { recursive: true });
// Both modes are built. Terraform deploys the pair that matches its access_mode variable.
Object.values(ACCESS_MODE).forEach((accessMode) => {
  const outputPath = (functionName: string): string => join(OUTPUT_DIRECTORY, `${functionName}.${accessMode}.js`);
  writeFileSync(outputPath('viewer-request'), compileViewerRequest(viewerRequestSource, accessMode, keyHashes));
  writeFileSync(outputPath('viewer-response'), compileViewerResponse(viewerResponseSource, accessMode));
});
console.log(`Edge functions built with ${keyHashes.length} tester key(s).`);
