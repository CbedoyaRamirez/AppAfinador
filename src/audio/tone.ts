import { getEngine } from "./engine";
import { ToneGenerator } from "./tone-generator";

let ownContext: AudioContext | null = null;

/** Reuses the running engine context, or a private one when the mic is off. */
function toneContext(): AudioContext {
  const engineCtx = getEngine().context;
  if (engineCtx) return engineCtx;
  ownContext ??= new AudioContext({ latencyHint: "interactive" });
  if (ownContext.state === "suspended") void ownContext.resume();
  return ownContext;
}

let tone: ToneGenerator | null = null;

/** Single reference tone per page (client only); play() must follow a user gesture. */
export function getTone(): ToneGenerator {
  tone ??= new ToneGenerator(toneContext, (muted) => getEngine().setMuted(muted));
  return tone;
}
