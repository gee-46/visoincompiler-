import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  timeout: 120000,
  use: {
    baseURL: "http://localhost:5173",
    launchOptions: { channel: "msedge", args: ["--enable-unsafe-swiftshader"] },
    acceptDownloads: true,
  },
});
