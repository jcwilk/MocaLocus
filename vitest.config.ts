import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    /** Long sim loops (~75ms/frame); run single-file to avoid vitest worker RPC timeouts. */
    testTimeout: 300_000,
    fileParallelism: false,
    maxWorkers: 1,
  },
});