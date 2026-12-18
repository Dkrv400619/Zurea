import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    pool: 'forks',
    execArgv: ['--experimental-sqlite'],
    include: ['src/**/*.test.ts', 'server/src/**/*.test.ts'],
    globals: false,
    clearMocks: true,
  },
});
