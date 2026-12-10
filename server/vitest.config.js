import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: ['./tests/globalSetup.js'],
    env: {
      DATABASE_URL: 'postgres://postgres:postgres@localhost:54329/evenly_test',
      JWT_SECRET: 'test-secret',
      CORS_ORIGIN: 'http://localhost:5173',
    },
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
