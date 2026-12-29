import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { installFakeMic, startMic } from "./helpers/fake-mic";

test.describe("permissions (RF-U06)", { tag: "@audio" }, () => {
  for (const [name, title] of [
    ["NotAllowedError", "Permiso de micrófono denegado"],
    ["NotFoundError", "No se encontró ningún micrófono"],
    ["NotReadableError", "El micrófono está en uso"],
  ] as const) {
    test(`${name} shows "${title}" with a retry`, async ({ page }) => {
      await installFakeMic(page, { fail: name });
      await page.goto("/tuner");
      await startMic(page);
      // Scoped to <main>: Next's route announcer is also role="alert".
      await expect(page.getByRole("main").getByRole("alert")).toContainText(title);
      await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
    });
  }
});

test("unsupported browser (no AudioWorklet) gets a clear message (RF-U06)", async ({ page }) => {
  await page.addInitScript(() => {
    // @ts-expect-error -- simulate a browser without AudioWorklet
    delete window.AudioWorkletNode;
  });
  await page.goto("/tuner");
  await startMic(page);
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Navegador no compatible");
});

test.describe("settings (RF-U07, RN-01)", () => {
  test("A4 persists and drives the tuner", async ({ page }) => {
    await page.goto("/settings");
    const a4 = page.getByLabel("La 4 (A4)");
    // The prerendered input can be filled before React hydrates; retry until it sticks.
    await expect(async () => {
      await a4.fill("442");
      await expect(page.getByText("442.0 Hz")).toBeVisible({ timeout: 500 });
    }).toPass({ timeout: 5000 });
    await page.reload();
    await expect(page.getByText("442.0 Hz")).toBeVisible();
    await page.getByRole("button", { name: "Restaurar valores por defecto" }).click();
    await expect(page.getByText("440.0 Hz")).toBeVisible();
  });

  test("light theme applies to the document", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("radio", { name: "Claro" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});

test.describe("accessibility (RF-U01)", () => {
  for (const route of ["/", "/tuner", "/harmonica", "/settings"]) {
    test(`${route} has no serious or critical axe violations`, async ({ page }) => {
      await installFakeMic(page, { frequency: 110 });
      await page.goto(route);
      if (route === "/tuner" || route === "/harmonica") await startMic(page);
      await page.waitForTimeout(500);
      const results = await new AxeBuilder({ page }).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});

test.describe("responsive layout (RF-U02)", () => {
  for (const route of ["/", "/tuner", "/harmonica", "/settings"]) {
    test(`${route} has no horizontal overflow`, async ({ page }) => {
      await installFakeMic(page, { frequency: 110 });
      await page.goto(route);
      if (route === "/tuner" || route === "/harmonica") await startMic(page);
      await page.waitForTimeout(400);
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    });
  }
});
