import { expect, test } from "@playwright/test";
import { installFakeMic, startMic } from "./helpers/fake-mic";
import { expectNote } from "./helpers/readout";

// RNF-05: after the first visit the app works with no network (Chromium only).

test("works offline after the first visit", async ({ page, context }) => {
  await installFakeMic(page, { frequency: 146.83, type: "sawtooth" });
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Controlled from the next load on (clients.claim also covers this one).
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await context.setOffline(true);
  await page.goto("/tuner");
  await page.getByRole("radio", { name: "Cromático" }).click();
  await startMic(page);
  await expectNote(page, "D3", 0);

  await page.goto("/harmonica");
  await expect(page.getByRole("grid", { name: "Mapa de celdas" }).or(page.getByRole("button", { name: "Activar micrófono" }))).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Ajustes" })).toBeVisible();
});
