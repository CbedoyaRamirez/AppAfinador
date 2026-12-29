import fs from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { installFakeMic, presetSettings, setGain, setTone, startMic } from "./helpers/fake-mic";

// SPEC §4.9 acceptance criteria.

async function openDiagnosis(page: Page) {
  await page.getByRole("radio", { name: "Diagnóstico" }).click();
  await page.getByRole("button", { name: "Empezar diagnóstico" }).click();
  await page.getByRole("button", { name: "Pausar" }).click();
}

function reportCell(page: Page, hole: number, row: "Sopla" | "Aspira") {
  return page.getByRole("button", { name: new RegExp(`^Celda ${hole} ${row}, `) });
}

test.describe("harmonica (SPEC §4.9)", { tag: "@audio" }, () => {
  test("CA-H01: 369.99 Hz on a C harp is a ½-step draw bend on hole 2", async ({ page }) => {
    await installFakeMic(page, { frequency: 369.99, type: "triangle" });
    await page.goto("/harmonica");
    await startMic(page);
    await expect(page.locator('[data-cell="2-draw-1-0"][data-active="true"]')).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Bend ½ · Gb4 · (0|\+1|−1) ¢/)).toBeVisible();
  });

  test("RF-H11: G4 highlights both hole 3 blow and hole 2 draw", async ({ page }) => {
    await installFakeMic(page, { frequency: 392, type: "triangle" });
    await page.goto("/harmonica");
    await startMic(page);
    await expect(page.locator('[data-cell="3-blow-0-0"][data-active="true"]')).toBeVisible({ timeout: 5000 });
    await expect(page.locator('[data-cell="2-draw-0-0"][data-active="true"]')).toBeVisible();
  });

  test("CA-H02: an A harp starts at A3 and ends at A6", async ({ page }) => {
    await installFakeMic(page, { frequency: 220 });
    await page.goto("/harmonica");
    await page.getByLabel("Tonalidad").selectOption("A");
    await startMic(page);
    await expect(page.getByRole("button", { name: /^Celda 1, Sopla ↑: A3/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Celda 10, Sopla ↑: A6/ })).toBeVisible();
  });

  for (const [temperament, label, status] of [
    ["just7", "Justa 7-limit", "Óptima"],
    ["equal", "Igual", "Desafinada"],
  ] as const) {
    test(`CA-H03/H04: draw 5 at −29.22 ¢ is "${status}" in ${label}`, async ({ page }) => {
      await presetSettings(page, { temperament });
      await installFakeMic(page, { frequency: 698.4565 * 2 ** (-29.22 / 1200), type: "triangle", gain: 0 });
      await page.goto("/harmonica");
      await startMic(page);
      await openDiagnosis(page);
      await reportCell(page, 5, "Aspira").click(); // re-measure this reed
      await setGain(page, 0.3);
      await expect(reportCell(page, 5, "Aspira")).toHaveAccessibleName(new RegExp(`: ${status}`), { timeout: 5000 });
    });
  }

  test("CA-H05: a silent reed is marked blocked after 3 s", async ({ page }) => {
    await installFakeMic(page, { frequency: 261.63, type: "triangle", gain: 0 });
    await page.goto("/harmonica");
    await startMic(page);
    await openDiagnosis(page);
    await reportCell(page, 1, "Sopla").click();
    await expect(reportCell(page, 1, "Sopla")).toHaveAccessibleName(/Obstruida/, { timeout: 6000 });
  });

  test("CA-H06: report has 20 reeds (diatonic) and 64 (chromatic 16); JSON export", async ({ page }) => {
    await installFakeMic(page, { frequency: 261.63, gain: 0 });
    await page.goto("/harmonica");
    await startMic(page);
    await openDiagnosis(page);
    const cells = page.getByRole("button", { name: /^Celda \d+ (Sopla|Aspira)/ });
    await expect(cells).toHaveCount(20);

    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exportar JSON" }).click()]);
    const report = JSON.parse(fs.readFileSync((await download.path())!, "utf8"));
    expect(report).toMatchObject({ schemaVersion: 1, model: "diatonic", key: "C" });
    expect(report.reeds).toHaveLength(20);

    await page.getByLabel("Armónica").selectOption("chromatic16");
    await page.getByRole("button", { name: "Empezar diagnóstico" }).click();
    await page.getByRole("button", { name: "Pausar" }).click();
    await expect(page.getByRole("button", { name: /^Celda \d+ (Sopla|Aspira)/ })).toHaveCount(64);
  });

  test("measures a reed played in tune, then waits for a breath before the next", async ({ page }) => {
    await installFakeMic(page, { frequency: 392, type: "triangle", gain: 0 });
    await page.goto("/harmonica");
    await startMic(page);
    await openDiagnosis(page);
    await reportCell(page, 2, "Aspira").click();
    await setGain(page, 0.3);
    await expect(reportCell(page, 2, "Aspira")).toHaveAccessibleName(/: Óptima/, { timeout: 5000 });
    // Hole 3 blow is also G4: the sustained note must not be credited to it.
    await page.waitForTimeout(1000);
    await expect(reportCell(page, 3, "Sopla")).toHaveAccessibleName(/Sin probar/);
    await setGain(page, 0);
    await page.waitForTimeout(150);
    await setTone(page, 392, 0.3);
    await expect(reportCell(page, 3, "Sopla")).toHaveAccessibleName(/: Óptima/, { timeout: 5000 });
  });
});
