import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/browser",
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --port 4177 --strictPort",
    url: "http://127.0.0.1:4177",
  },
  use: {
    baseURL: "http://127.0.0.1:4177",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
});
