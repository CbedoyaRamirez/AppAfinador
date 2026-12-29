import { test } from "@playwright/test";
import { startMic } from "./helpers/fake-mic";
import { expectNote } from "./helpers/readout";

// Smoke test through Chromium's own fake capture device (real getUserMedia path,
// WAV fixture from global-setup): a 110 Hz harmonic signal must read A2.

test("Chromium fake capture device: 110 Hz WAV reads A2", async ({ page }) => {
  await page.goto("/tuner");
  await page.getByRole("radio", { name: "Cromático" }).click();
  await startMic(page);
  await expectNote(page, "A2", 0, 2, 8000);
});
