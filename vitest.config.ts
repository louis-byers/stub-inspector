import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { include: ['{packages,services}/*/test/**/*.test.ts', 'scripts/test/**/*.test.ts'] } });
