// Stryker's workers inherit this, and SPEC section 14 asks for 50 cases here instead of 1,000.
process.env.FAST_CHECK_RUNS = "50";

export default {
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  mutate: ["{rules,actions}/**/*.ts", "!**/*.test.ts"],
  ignorePatterns: [".next", "design", "playwright-report", "test-results"],
  reporters: ["clear-text", "progress", "html"],
  thresholds: { high: 95, low: 90, break: 90 },
};
