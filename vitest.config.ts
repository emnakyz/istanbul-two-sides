import { defineConfig } from 'vitest/config';
export default defineConfig({ /* seconds are plenty alone, but other jobs may keep the processor busy */ test: { testTimeout: 20_000, include: ['tests/unit/**/*.test.ts'] } });
