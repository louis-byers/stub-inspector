import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

export const readEdgeSource = (fileName: string): string =>
  readFileSync(join(import.meta.dirname, '..', 'src', fileName), 'utf8');

/**
 * Runs the exact text that is deployed, with only what runtime 2.0 provides: the language and
 * require('crypto'). Anything else, such as process, URL or console, is undefined and would throw.
 */
export const loadEdgeFunction = <Event, Result>(functionCode: string): ((event: Event) => Result) => {
  const requireModule = (moduleName: string): unknown => {
    if (moduleName !== 'crypto') throw new Error(`Module ${moduleName} is not available.`);
    return { createHash };
  };
  const handler = runInNewContext(`'use strict';\n${functionCode}\nhandler;`, { require: requireModule }) as (
    event: Event,
  ) => Result;
  // Serialising both ways keeps values from leaking between the two contexts.
  return (event) => JSON.parse(JSON.stringify(handler(structuredClone(event)))) as Result;
};
