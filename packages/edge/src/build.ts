import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import type { TesterKeyHash } from './key-hashes.ts';
import { ACCESS_MODE, securityHeaders, type AccessMode } from './security-headers.ts';

const MAX_FUNCTION_BYTES = 10_240;
// Edge functions can't import or export, so the shared key check is copied in without its export keyword.
const TESTER_KEY_SOURCE = readFileSync(join(import.meta.dirname, 'tester-key.ts'), 'utf8').replace(/^export /gm, '');

const compileEdgeFunction = (
  typescriptSource: string,
  handlerName: string,
  builtInConstants: readonly string[],
): string => {
  const { outputText } = ts.transpileModule(typescriptSource, {
    // ES2017 turns object spread into Object.assign, which the runtime supports.
    compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext, removeComments: true },
  });
  const functionCode = [
    ...builtInConstants,
    outputText,
    `function handler(event) { return ${handlerName}(event); }\n`,
  ].join('\n');
  if (Buffer.byteLength(functionCode) > MAX_FUNCTION_BYTES) {
    throw new Error(`${handlerName} is over CloudFront's 10 KB limit. Revoke unused tester keys.`);
  }
  return functionCode;
};

const defineConstant = (name: string, value: unknown): string => `const ${name} = ${JSON.stringify(value)};`;

export const compileViewerRequest = (
  typescriptSource: string,
  accessMode: AccessMode,
  keyHashes: readonly TesterKeyHash[],
): string => {
  const isGateActive = accessMode === ACCESS_MODE.PRIVATE;
  return compileEdgeFunction(TESTER_KEY_SOURCE + typescriptSource, 'handleViewerRequest', [
    'const nodeCrypto = require("crypto");',
    defineConstant('IS_GATE_ACTIVE', isGateActive),
    defineConstant('SECURITY_HEADERS', securityHeaders(accessMode)),
    defineConstant('TESTER_KEY_HASHES', isGateActive ? keyHashes : []),
  ]);
};

export const compileViewerResponse = (typescriptSource: string, accessMode: AccessMode): string =>
  compileEdgeFunction(typescriptSource, 'handleViewerResponse', [
    defineConstant('SECURITY_HEADERS', securityHeaders(accessMode)),
  ]);
