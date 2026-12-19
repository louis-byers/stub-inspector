import { META_CONTENT_SECURITY_POLICY } from '@paystub-checker/edge/security-headers';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

/** Build only, because the development server relies on inline scripts. */
const contentSecurityPolicyTag: Plugin = {
  name: 'content-security-policy-tag',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: META_CONTENT_SECURITY_POLICY },
      injectTo: 'head-prepend',
    },
  ],
};

export default defineConfig({ plugins: [react(), contentSecurityPolicyTag] });
