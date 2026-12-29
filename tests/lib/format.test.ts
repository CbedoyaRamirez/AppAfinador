import { describe, expect, it } from "vitest";
import { clamp, formatCents, formatHz, formatSignedCents, splitNoteName } from "@/lib/format";

describe("format (RF-T01)", () => {
  it("formats Hz with two decimals", () => {
    expect(formatHz(82.4069)).toBe("82.41");
    expect(formatHz(440)).toBe("440.00");
  });

  it("formats signed integer cents with a true minus", () => {
    expect(formatCents(3.4)).toBe("+3");
    expect(formatCents(-12.6)).toBe("−13");
    expect(formatCents(0.4)).toBe("0");
    expect(formatCents(-0.4)).toBe("0");
  });

  it("formats signed decimal cents without negative zero", () => {
    expect(formatSignedCents(20)).toBe("+20.0");
    expect(formatSignedCents(-0.04)).toBe("0.0");
    expect(formatSignedCents(-3.46)).toBe("−3.5");
    expect(formatSignedCents(0.4, 0)).toBe("0");
  });

  it("clamps", () => {
    expect(clamp(70, -50, 50)).toBe(50);
    expect(clamp(-70, -50, 50)).toBe(-50);
    expect(clamp(3, -50, 50)).toBe(3);
  });

  it("splits note names for display", () => {
    expect(splitNoteName("C#")).toEqual({ letter: "C", accidental: "♯" });
    expect(splitNoteName("Eb")).toEqual({ letter: "E", accidental: "♭" });
    expect(splitNoteName("A")).toEqual({ letter: "A", accidental: "" });
  });
});
