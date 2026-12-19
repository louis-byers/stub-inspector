import { join } from 'node:path';
import { build } from 'rolldown';

const API_PACKAGE = join(import.meta.dirname, '..', 'services', 'api');
// Each name is a file in services/api/src and a function in infra/modules/api/functions.tf.
const FUNCTION_NAMES = ['authorizer', 'health'];

await Promise.all(
  FUNCTION_NAMES.map((functionName) =>
    build({
      input: join(API_PACKAGE, 'src', `${functionName}.ts`),
      platform: 'node',
      output: { file: join(API_PACKAGE, 'dist', functionName, 'index.mjs'), format: 'esm', codeSplitting: false },
    }),
  ),
);
console.log(`Lambda bundles built: ${FUNCTION_NAMES.join(', ')}.`);
