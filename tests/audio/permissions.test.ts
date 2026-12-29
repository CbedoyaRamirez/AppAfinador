import { afterEach, describe, expect, it, vi } from "vitest";
import {
  classifyMediaError,
  MicrophoneError,
  MIC_CONSTRAINTS,
  requestMicrophone,
} from "@/audio/permissions";

function domError(name: string): Error {
  const e = new Error(name);
  e.name = name;
  return e;
}

describe("classifyMediaError (RF-U06)", () => {
  it.each([
    ["NotAllowedError", "denied"],
    ["SecurityError", "denied"],
    ["NotFoundError", "not-found"],
    ["OverconstrainedError", "not-found"],
    ["NotReadableError", "busy"],
    ["AbortError", "busy"],
    ["TypeError", "unsupported"],
  ] as const)("%s → %s", (name, kind) => {
    expect(classifyMediaError(domError(name))).toBe(kind);
  });

  it("treats unknown values as unsupported", () => {
    expect(classifyMediaError("weird")).toBe("unsupported");
  });
});

describe("requestMicrophone", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("disables echo cancellation, noise suppression and AGC (ADR-08)", async () => {
    const stream = { id: "s" };
    const getUserMedia = vi.fn().mockResolvedValue(stream);
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    await expect(requestMicrophone()).resolves.toBe(stream);
    expect(getUserMedia).toHaveBeenCalledWith(MIC_CONSTRAINTS);
    expect(MIC_CONSTRAINTS.audio).toMatchObject({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
  });

  it("fails with insecure-context outside HTTPS", async () => {
    vi.stubGlobal("isSecureContext", false);
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn() } });
    await expect(requestMicrophone()).rejects.toMatchObject({ kind: "insecure-context" });
  });

  it("fails with unsupported when getUserMedia is missing", async () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {});
    await expect(requestMicrophone()).rejects.toBeInstanceOf(MicrophoneError);
    await expect(requestMicrophone()).rejects.toMatchObject({ kind: "unsupported" });
  });

  it("maps a denied permission", async () => {
    vi.stubGlobal("isSecureContext", true);
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: vi.fn().mockRejectedValue(domError("NotAllowedError")) },
    });
    await expect(requestMicrophone()).rejects.toMatchObject({ kind: "denied" });
  });
});
