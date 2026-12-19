// Checks the files "npm run build" wrote, which are the ones that get deployed.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readKeyHashes } from '../../../scripts/key-files.ts';
import { compileViewerRequest } from '../src/build.ts';
import { ACCESS_MODE, META_CONTENT_SECURITY_POLICY } from '../src/security-headers.ts';
import { loadEdgeFunction, readEdgeSource } from './load-edge-function.ts';

const repositoryRoot = join(import.meta.dirname, '..', '..', '..');
const siteDirectory = join(repositoryRoot, 'apps', 'web', 'dist');
const readSiteFile = (path: string): string => readFileSync(join(siteDirectory, path), 'utf8');

describe('built site', () => {
  it.each(['index.html', 'gate/index.html'])('%s has the content security policy and no inline code', (page) => {
    const html = readSiteFile(page).replaceAll('&#39;', "'");
    expect(html).toContain(`content="${META_CONTENT_SECURITY_POLICY}"`);
    expect(html).not.toMatch(/<script(?![^>]*\ssrc=)|<style|\sstyle=|\son\w+=/);
  });

  it('disallows all robots', () => {
    expect(readSiteFile('robots.txt')).toBe('User-agent: *\nDisallow: /\n');
  });

  it('contains only the expected files, and no tester key hash', () => {
    const files = readdirSync(siteDirectory, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
    const unexpectedFiles = files.filter(({ name }) => !/\.(html|css|js)$|^robots\.txt$/.test(name));
    expect(unexpectedFiles).toEqual([]);
    const siteText = files.map(({ parentPath, name }) => readFileSync(join(parentPath, name), 'utf8')).join('\n');
    expect(siteText).not.toMatch(/secretHash|TESTER_KEY_HASHES/);
    readKeyHashes().forEach(({ secretHash }) => expect(siteText).not.toContain(secretHash));
  });
});

describe('built edge function', () => {
  it('matches the current source and keys, and closes the gate', () => {
    const deployedCode = readFileSync(join(import.meta.dirname, '..', 'dist', 'viewer-request.private.js'), 'utf8');
    const source = readEdgeSource('viewer-request.ts');
    expect(deployedCode).toBe(compileViewerRequest(source, ACCESS_MODE.PRIVATE, readKeyHashes()));
    const gate = loadEdgeFunction<ViewerRequestEvent, EdgeResponse>(deployedCode);
    const result = gate({
      context: { requestId: 'request-1' },
      request: { method: 'GET', uri: '/', querystring: {}, headers: {}, cookies: {} },
    });
    expect(result.statusCode).toBe(302);
  });
});
