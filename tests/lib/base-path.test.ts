import { describe, expect, it } from "vitest";
import { normalize, withBase } from "@/lib/base-path";

describe("base path (ARCHITECTURE §8)", () => {
  it("normalizes the configured base", () => {
    expect(normalize("")).toBe("");
    expect(normalize("/")).toBe("");
    expect(normalize("AppAfinador")).toBe("/AppAfinador");
    expect(normalize("/AppAfinador/")).toBe("/AppAfinador");
  });

  it("prefixes absolute paths", () => {
    expect(withBase("/sw.js", "")).toBe("/sw.js");
    expect(withBase("/sw.js", "/AppAfinador")).toBe("/AppAfinador/sw.js");
    expect(withBase("/", "/AppAfinador")).toBe("/AppAfinador/");
  });

  it("rejects relative paths", () => {
    expect(() => withBase("sw.js", "")).toThrow();
  });
});
