import { defineConfig } from "vitest/config";

// Each test runs a real bundler, so tests run one at a time with room for slow builds
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 300_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
