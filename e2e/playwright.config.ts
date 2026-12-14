import { defineConfig, devices } from "@playwright/test";

const FRONTEND_URL = process.env.FRONTEND_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: FRONTEND_URL,
    trace: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Arranca el frontend si no está ya levantado (npm run dev en ../frontend).
  webServer: {
    command: "npm run dev --prefix ../frontend",
    url: FRONTEND_URL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
