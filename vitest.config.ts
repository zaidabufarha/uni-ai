import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{app,actions,queries,rules,assistant,ui,db,examples}/**/*.test.{ts,tsx}"],
    setupFiles: ["./vitest.setup.ts"],
    allowOnly: false,
  },
});
