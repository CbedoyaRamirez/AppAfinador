import { expect, test } from "@playwright/test";
import { installFakeMic, presetSettings, setTone, startMic } from "./helpers/fake-mic";
import { expectNote, readNote } from "./helpers/readout";

// SPEC §3.4 acceptance criteria, end to end through the real audio graph.

test.describe("tuner (SPEC §3.4)", { tag: "@audio" }, () => {
  test("CA-T01: 82.41 Hz in chromatic mode reads E2, 82.41 Hz, 0 ¢", async ({ page }) => {
    await installFakeMic(page, { frequency: 82.4069, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Cromático" }).click();
    await startMic(page);
    await expectNote(page, "E2", 0);
    expect((await readNote(page)).hz).toBeCloseTo(82.41, 1);
  });

  test("CA-T02: with A4 = 432 Hz a 432 Hz tone reads A4, 0 ¢", async ({ page }) => {
    await presetSettings(page, { a4: 432 });
    await installFakeMic(page, { frequency: 432, type: "triangle" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Cromático" }).click();
    await startMic(page);
    await expectNote(page, "A4", 0);
  });

  test("CA-T03: 5-string bass, 30.87 Hz with harmonics reads B0 without octave error", async ({ page }) => {
    await installFakeMic(page, { frequency: 30.8677, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Guiado" }).click();
    await page.getByLabel("Instrumento").selectOption("bass5");
    await startMic(page);
    await expectNote(page, "B0", 0, 1, 8000);
  });

  test("CA-T04: noise below the gate shows no note", async ({ page }) => {
    // White noise at ≈ −62 dBFS RMS, gate at the default −50 dBFS.
    await installFakeMic(page, { noise: 0.0014 });
    await page.goto("/tuner");
    await startMic(page);
    await page.waitForTimeout(1500);
    const r = await readNote(page);
    expect(r.state).toBe("idle");
    await expect(page.getByText("Toca una nota")).toBeVisible();
  });

  test("CA-T05: standard guitar, 80 Hz targets string 6 (E2) at −51 ¢ and says to tune up", async ({ page }) => {
    await installFakeMic(page, { frequency: 80, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Guiado" }).click();
    await startMic(page);
    await expectNote(page, "E2", -51, 1);
    await expect(page.getByText("▼ Grave · sube")).toBeVisible();
  });

  test("CA-T06: a steady in-tune string becomes 'Afinada'", async ({ page }) => {
    await installFakeMic(page, { frequency: 110, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Guiado" }).click();
    await startMic(page);
    await expect(page.getByText("✓ Afinado")).toBeVisible({ timeout: 5000 });
    await expect(page.getByRole("button", { name: /Cuerda 5\s*,\s*A2\s*,\s*Afinada/ })).toBeVisible();
  });

  test("follows pitch changes and switches to the strobe view", async ({ page }) => {
    await installFakeMic(page, { frequency: 196, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Cromático" }).click();
    await startMic(page);
    await expectNote(page, "G3", 0);
    await setTone(page, 440 * 2 ** (12 / 1200));
    await expectNote(page, "A4", 12);
    await page.getByRole("radio", { name: "Estrobo" }).click();
    await expect(page.locator("canvas")).toBeVisible();
  });

  test("reference tone plays a string note and pauses detection", async ({ page }) => {
    await installFakeMic(page, { frequency: 110, type: "sawtooth" });
    await page.goto("/tuner");
    await page.getByRole("radio", { name: "Guiado" }).click();
    await startMic(page);
    await page.getByRole("button", { name: "▶ Tocar" }).click();
    await expect(page.getByText("Detección en pausa mientras suena el tono.")).toBeVisible();
    await expect.poll(async () => (await readNote(page)).state, { timeout: 3000 }).toBe("idle");
    await page.getByRole("button", { name: "■ Parar" }).click();
    await expect(page.getByText("✓ Afinado")).toBeVisible({ timeout: 5000 });
  });
});
