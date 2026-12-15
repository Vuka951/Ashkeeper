import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: "http://127.0.0.1:1420",
    browserName: process.env.ASHKEEPER_WEBKIT === "1" ? "webkit" : "chromium",
    channel:
      process.env.ASHKEEPER_WEBKIT === "1"
        ? undefined
        : process.env.CHROME_CHANNEL,
  },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:1420",
    reuseExistingServer: !process.env.CI,
  },
});
