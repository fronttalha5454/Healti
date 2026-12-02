import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // PGlite starts a WASM Postgres per test file; give integration tests room.
    testTimeout: 20000,
    hookTimeout: 30000,
  },
});
