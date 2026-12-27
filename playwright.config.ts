import { defineConfig } from "@playwright/test";
const preview = process.env.ASHKEEPER_PREVIEW === "1";
const url = "http://127.0.0.1:" + (preview ? 4173 : 1420);
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.e2e.ts",
  use: {
    baseURL: url,
    browserName: process.env.ASHKEEPER_WEBKIT === "1" ? "webkit" : "chromium",
    channel:
      process.env.ASHKEEPER_WEBKIT === "1"
        ? undefined
        : process.env.CHROME_CHANNEL,
  },
  webServer: {
    command: preview
      ? "npx --no-install vite preview --host 127.0.0.1 --port 4173 --strictPort"
      : "npm run dev",
    url,
    reuseExistingServer: !preview && !process.env.CI,
  },
});
