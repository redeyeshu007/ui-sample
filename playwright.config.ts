import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 300_000,
  workers: 1,
  reporter: [["list"]],
  outputDir: "test-results",
  use: { baseURL: "http://localhost:4173", channel: "msedge", viewport: { width: 1440, height: 900 }, actionTimeout: 15_000 },
  expect: { timeout: 20_000 },
  webServer: { command: "npm run build && npx vite preview --port 4173 --strictPort", url: "http://localhost:4173", timeout: 180_000, reuseExistingServer: false },
});
