import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3100";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: true,
  use: { ...devices["Desktop Chrome"], baseURL: url },
  projects: [
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 } } },
  ],
  webServer: { command: "pnpm start --port 3100", url, reuseExistingServer: false },
});
