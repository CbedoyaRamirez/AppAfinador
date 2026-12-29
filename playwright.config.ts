import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 4320;
export const FAKE_CAPTURE_WAV = path.resolve("test-results/fixtures/a2-110hz.wav");

/**
 * E2E against the static export (ARCHITECTURE §7.2). Run `npm run build` first
 * (`npm run e2e` does both). Audio is injected per test via tests/e2e/helpers/fake-mic.ts.
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  webServer: {
    command: `node scripts/serve-out.mjs`,
    env: { PORT: String(PORT) },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    {
      name: "chromium-mobile",
      testIgnore: /fake-capture/,
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 360, height: 740 },
        screen: { width: 360, height: 740 },
        launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] },
      },
    },
    {
      name: "chromium-desktop",
      testIgnore: /fake-capture/,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, launchOptions: { args: ["--autoplay-policy=no-user-gesture-required"] } },
    },
    {
      name: "firefox-desktop",
      testIgnore: /fake-capture|offline|latency/,
      use: {
        ...devices["Desktop Firefox"],
        viewport: { width: 1280, height: 800 },
        launchOptions: { firefoxUserPrefs: { "media.autoplay.default": 0, "media.autoplay.block-webaudio": false } },
      },
    },
    {
      name: "webkit-mobile",
      testIgnore: /fake-capture|offline|latency/,
      // Playwright's WebKit for Windows ships without Web Audio / mediaDevices:
      // audio tests cannot run there (real Safari is verified manually, PLAN §6).
      grepInvert: /@audio/,
      use: { ...devices["iPhone 13"], viewport: { width: 360, height: 740 }, screen: { width: 360, height: 740 } },
    },
    {
      name: "chromium-fake-capture",
      testMatch: /fake-capture/,
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: {
          args: [
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            `--use-file-for-fake-audio-capture=${FAKE_CAPTURE_WAV}`,
            "--autoplay-policy=no-user-gesture-required",
          ],
        },
      },
    },
  ],
});
