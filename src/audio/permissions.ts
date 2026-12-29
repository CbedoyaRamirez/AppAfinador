/** Microphone access with typed failures (SPEC RF-U06, ADR-08). */

export type MicErrorKind = "denied" | "not-found" | "busy" | "insecure-context" | "unsupported";

export class MicrophoneError extends Error {
  constructor(
    readonly kind: MicErrorKind,
    options?: { cause?: unknown },
  ) {
    super(`Microphone unavailable: ${kind}`, options);
    this.name = "MicrophoneError";
  }
}

/** Browser voice processing distorts pitch and dynamics, so all of it is off. */
export const MIC_CONSTRAINTS = {
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
  },
  video: false,
} as const satisfies MediaStreamConstraints;

export function classifyMediaError(error: unknown): MicErrorKind {
  const name = error instanceof Error ? error.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "denied";
    case "NotFoundError":
    case "OverconstrainedError":
      return "not-found";
    case "NotReadableError":
    case "AbortError":
      return "busy";
    default:
      return "unsupported";
  }
}

export async function requestMicrophone(): Promise<MediaStream> {
  if (!globalThis.isSecureContext) throw new MicrophoneError("insecure-context");
  const mediaDevices = (globalThis.navigator as Navigator | undefined)?.mediaDevices;
  if (!mediaDevices?.getUserMedia) throw new MicrophoneError("unsupported");
  try {
    return await mediaDevices.getUserMedia(MIC_CONSTRAINTS);
  } catch (error) {
    throw new MicrophoneError(classifyMediaError(error), { cause: error });
  }
}
