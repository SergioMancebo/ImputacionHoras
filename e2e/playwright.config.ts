import { existsSync } from "node:fs";
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

/**
 * Entorno propio para e2e, separado del de desarrollo:
 * - backend en :8100 contra la BD `<POSTGRES_DB>_e2e`, que se borra y migra en cada ejecución;
 * - frontend compilado (`next build` + `next start`) en :3100.
 * El primer admin se crea al arrancar con ADMIN_EMAIL y ADMIN_PASSWORD de ../.env.
 */
const ROOT = path.resolve(__dirname, "..");
const envFile = path.join(ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const BACKEND_PORT = 8100;
const FRONTEND_PORT = 3100;
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;

function e2eDatabaseUrl(): string {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("Falta DATABASE_URL en .env");
  const url = new URL(raw);
  url.pathname = `${url.pathname.replace(/\/$/, "")}_e2e`;
  return url.toString();
}

const python = path.join(
  ROOT,
  "backend",
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);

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
  webServer: [
    {
      command: `"${python}" -m app.prepare_db --reset && "${python}" -m uvicorn app.main:app --port ${BACKEND_PORT}`,
      cwd: path.join(ROOT, "backend"),
      env: { DATABASE_URL: e2eDatabaseUrl() },
      url: `http://localhost:${BACKEND_PORT}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npm run build && npm run start -- --port ${FRONTEND_PORT}`,
      cwd: path.join(ROOT, "frontend"),
      env: { API_URL: `http://localhost:${BACKEND_PORT}` },
      url: `${FRONTEND_URL}/login`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
