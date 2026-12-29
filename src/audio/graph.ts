import type { FilterPreset } from "@/dsp/presets";
import { PITCH_PROCESSOR_NAME } from "./messages";

/**
 * Detection graph (ARCHITECTURE §2.1):
 * mic → GainNode → highpass → lowpass → AudioWorklet → GainNode(0) → destination.
 * The silent sink keeps the worklet pulled by the render graph in every browser.
 */
export interface AudioGraph {
  source: MediaStreamAudioSourceNode;
  input: GainNode;
  highpass: BiquadFilterNode;
  lowpass: BiquadFilterNode;
  worklet: AudioWorkletNode;
  sink: GainNode;
}

/** Filter/gain changes ramp with this time constant to avoid clicks (ARCH §2.2). */
const RAMP_TAU_S = 0.02;
const BUTTERWORTH_Q = Math.SQRT1_2;

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

export function buildGraph(
  ctx: AudioContext,
  stream: MediaStream,
  preset: FilterPreset,
  inputGainDb: number,
): AudioGraph {
  const source = ctx.createMediaStreamSource(stream);
  const input = new GainNode(ctx, { gain: dbToGain(inputGainDb) });
  const highpass = new BiquadFilterNode(ctx, { type: "highpass", Q: BUTTERWORTH_Q, frequency: preset.highpassHz });
  const lowpass = new BiquadFilterNode(ctx, {
    type: "lowpass",
    Q: BUTTERWORTH_Q,
    frequency: lowpassFrequency(ctx, preset),
  });
  const worklet = new AudioWorkletNode(ctx, PITCH_PROCESSOR_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
  });
  const sink = new GainNode(ctx, { gain: 0 });
  source.connect(input).connect(highpass).connect(lowpass).connect(worklet).connect(sink).connect(ctx.destination);
  return { source, input, highpass, lowpass, worklet, sink };
}

export function applyPreset(graph: AudioGraph, ctx: AudioContext, preset: FilterPreset): void {
  graph.highpass.frequency.setTargetAtTime(preset.highpassHz, ctx.currentTime, RAMP_TAU_S);
  graph.lowpass.frequency.setTargetAtTime(lowpassFrequency(ctx, preset), ctx.currentTime, RAMP_TAU_S);
}

export function setInputGain(graph: AudioGraph, ctx: AudioContext, db: number): void {
  graph.input.gain.setTargetAtTime(dbToGain(db), ctx.currentTime, RAMP_TAU_S);
}

export function disconnectGraph(graph: AudioGraph): void {
  for (const node of [graph.source, graph.input, graph.highpass, graph.lowpass, graph.worklet, graph.sink]) {
    node.disconnect();
  }
}

/** "Bypass" = cutoff at 0.9 · Nyquist. */
function lowpassFrequency(ctx: AudioContext, preset: FilterPreset): number {
  const bypass = 0.9 * (ctx.sampleRate / 2);
  return preset.lowpassHz === null ? bypass : Math.min(preset.lowpassHz, bypass);
}
