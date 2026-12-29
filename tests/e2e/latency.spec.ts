import { expect, test } from "@playwright/test";
import { installFakeMic, setTone, startMic } from "./helpers/fake-mic";

// RNF-01: hop end → painted frame, p95 < 50 ms (debug overlay, ARCH §7.3).

test("latency p95 stays below 50 ms while the pitch moves", async ({ page }) => {
  await installFakeMic(page, { frequency: 110, type: "sawtooth" });
  await page.goto("/tuner?debug=1");
  await page.getByRole("radio", { name: "Cromático" }).click();
  await startMic(page);
  for (let i = 0; i < 12; i++) {
    await setTone(page, 82 + i * 20);
    await page.waitForTimeout(250);
  }
  const overlay = page.getByRole("complementary", { name: "Depuración" });
  const text = (await overlay.textContent()) ?? "";
  const match = /p95 ([\d.]+) ms \(n=(\d+)\)/.exec(text);
  expect(match, text).not.toBeNull();
  const [, p95, n] = match!;
  expect(Number(n)).toBeGreaterThan(100);
  expect(Number(p95)).toBeLessThan(50);
});
