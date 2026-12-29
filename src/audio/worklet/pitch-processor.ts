/**
 * AudioWorklet entry point. Bundled by scripts/build-worklet.mjs into
 * public/worklets/pitch-processor.js; never imported by the app bundle.
 */
import { PITCH_PROCESSOR_NAME, type ToWorkletMessage } from "../messages";
import { PitchProcessorCore } from "./pitch-core";

// AudioWorkletGlobalScope members (not part of the DOM lib).
declare const sampleRate: number;
declare const currentTime: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, ctor: new () => AudioWorkletProcessor): void;

class PitchProcessor extends AudioWorkletProcessor {
  private readonly core = new PitchProcessorCore(sampleRate, (message) => this.port.postMessage(message));

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<ToWorkletMessage>) => this.core.handleMessage(event.data);
  }

  process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (channel) this.core.process(channel, currentTime);
    return true;
  }
}

registerProcessor(PITCH_PROCESSOR_NAME, PitchProcessor);
