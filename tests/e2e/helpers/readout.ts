import { expect, type Page } from "@playwright/test";

/** Parses the cents readout ("+3", "−51", "0") into a number. */
export function parseCents(text: string): number {
  return Number(text.replace("−", "-").replace("+", ""));
}

export async function readNote(page: Page) {
  const root = page.getByTestId("note-readout");
  return {
    state: await root.getAttribute("data-state"),
    note: `${await page.getByTestId("note-letter").textContent()}${await page.getByTestId("note-accidental").textContent()}${await page.getByTestId("note-octave").textContent()}`,
    hz: Number(await page.getByTestId("note-hz").textContent()),
    cents: parseCents((await page.getByTestId("note-cents").textContent()) ?? "NaN"),
  };
}

/** Waits until the readout shows `note` with cents within ±tolerance of `cents`. */
export async function expectNote(page: Page, note: string, cents: number, tolerance = 1, timeout = 5000): Promise<void> {
  await expect
    .poll(
      async () => {
        const r = await readNote(page);
        return r.note === note && Math.abs(r.cents - cents) <= tolerance ? "ok" : JSON.stringify(r);
      },
      { timeout },
    )
    .toBe("ok");
}
