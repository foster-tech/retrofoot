import { fileURLToPath } from "node:url";

import { defineConfig } from "playwright/test";

const baseURL = "http://127.0.0.1:3217";
const { E2E_DATABASE_URL, E2E_AUTH_SECRET, E2E_WEBHOOK_SECRET, E2E_STRIPE_KEY } = process.env;
if (!E2E_DATABASE_URL || !E2E_AUTH_SECRET || !E2E_WEBHOOK_SECRET || !E2E_STRIPE_KEY || !E2E_STRIPE_KEY.startsWith("sk_test_")) {
  throw new Error("Configure um banco e segredos descartáveis para os testes de homologação.");
}

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.spec.mjs",
  workers: 1,
  retries: 0,
  timeout: 240_000,
  reporter: "list",
  use: { baseURL, browserName: "chromium" },
  webServer: {
    command: "node .next/standalone/server.js",
    cwd: fileURLToPath(new URL("../..", import.meta.url)),
    url: `${baseURL}/api/health/ready`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      HOSTNAME: "127.0.0.1", PORT: "3217", DATABASE_URL: E2E_DATABASE_URL,
      BETTER_AUTH_URL: baseURL, BETTER_AUTH_TRUSTED_ORIGINS: baseURL, BETTER_AUTH_SECRET: E2E_AUTH_SECRET,
      STRIPE_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET, STRIPE_SECRET_KEY: E2E_STRIPE_KEY, STRIPE_PREMIUM_PRICE_ID: "",
      RESEND_API_KEY: "", AUTH_EMAIL_FROM: "", NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
