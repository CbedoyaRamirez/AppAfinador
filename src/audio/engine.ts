import type { FilterPreset } from "@/dsp/presets";
import { applyPreset, buildGraph, disconnectGraph, setInputGain, type AudioGraph } from "./graph";
import {
  DEFAULT_DETECTOR_SETTINGS,
  type DetectorSettings,
  type FromWorkletMessage,
  type ToWorkletMessage,
} from "./messages";
import { withBase } from "@/lib/base-path";
import { MicrophoneError, requestMicrophone, type MicErrorKind } from "./permissions";

/** Bundled worklet (scripts/build-worklet.mjs); kept out of messages.ts, which the worklet imports. */
export const PITCH_PROCESSOR_URL = withBase("/worklets/pitch-processor.js");

/** Engine lifecycle (ARCHITECTURE §2.4). */
export type EngineStatus = "idle" | "requesting-permission" | "running" | "suspended" | "error";

export interface EngineState {
  status: EngineStatus;
  error: MicErrorKind | null;
  sampleRate: number | null;
}

/** User-tunable detector settings; the window and range come from the preset. */
export type UserDetectorSettings = Pick<DetectorSettings, "clarityThreshold" | "gateDb">;

type MessageListener = (message: FromWorkletMessage, audioTimeAtReceipt: number) => void;
type StateListener = (state: EngineState) => void;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private graph: AudioGraph | null = null;
  private analyser: AnalyserNode | null = null;
  private state: EngineState = { status: "idle", error: null, sampleRate: null };
  private preset: FilterPreset | null = null;
  private user: UserDetectorSettings = {
    clarityThreshold: DEFAULT_DETECTOR_SETTINGS.clarityThreshold,
    gateDb: DEFAULT_DETECTOR_SETTINGS.gateDb,
  };
  private inputGainDb = 0;
  private readonly messageListeners = new Set<MessageListener>();
  private readonly stateListeners = new Set<StateListener>();
  private readonly onVisibility = () => void this.handleVisibility();

  get current(): EngineState {
    return this.state;
  }

  /** The running AudioContext (shared with the reference tone), if any. */
  get context(): AudioContext | null {
    return this.state.status === "running" || this.state.status === "suspended" ? this.ctx : null;
  }

  /**
   * Spectrum/waveform tap after the filters (RF-U04), created on first use so it
   * costs nothing while the visualisation is off.
   */
  getAnalyser(): AnalyserNode | null {
    if (!this.ctx || !this.graph) return null;
    if (!this.analyser) {
      this.analyser = new AnalyserNode(this.ctx, { fftSize: 4096, smoothingTimeConstant: 0.6 });
      this.graph.lowpass.connect(this.analyser);
    }
    return this.analyser;
  }

  /** Audio clock in seconds, or null when not running. */
  get audioTime(): number | null {
    return this.ctx?.currentTime ?? null;
  }

  onMessage(listener: MessageListener): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  /**
   * Must be called from a user gesture: the AudioContext is created synchronously
   * before any await so iOS Safari lets it start (ARCH §2.4).
   */
  async start(preset: FilterPreset, user: UserDetectorSettings, inputGainDb = 0): Promise<void> {
    if (this.state.status === "running" || this.state.status === "requesting-permission") return;
    this.preset = preset;
    this.user = user;
    this.inputGainDb = inputGainDb;
    if (typeof AudioWorkletNode === "undefined" || typeof AudioContext === "undefined") {
      this.setState({ status: "error", error: "unsupported", sampleRate: null });
      return;
    }
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.ctx = ctx;
    this.setState({ status: "requesting-permission", error: null, sampleRate: ctx.sampleRate });
    try {
      const resumed = ctx.resume();
      await ctx.audioWorklet.addModule(PITCH_PROCESSOR_URL);
      this.stream = await requestMicrophone();
      await resumed;
      this.graph = buildGraph(ctx, this.stream, preset, inputGainDb);
      this.graph.worklet.port.onmessage = (event: MessageEvent<FromWorkletMessage>) => {
        const t = ctx.currentTime;
        for (const listener of this.messageListeners) listener(event.data, t);
      };
      this.sendConfig();
      document.addEventListener("visibilitychange", this.onVisibility);
      this.setState({ status: "running", error: null, sampleRate: ctx.sampleRate });
    } catch (error) {
      const kind = error instanceof MicrophoneError ? error.kind : "unsupported";
      await this.teardown();
      this.setState({ status: "error", error: kind, sampleRate: null });
    }
  }

  async stop(): Promise<void> {
    await this.teardown();
    this.setState({ status: "idle", error: null, sampleRate: null });
  }

  setPreset(preset: FilterPreset): void {
    this.preset = preset;
    if (this.graph && this.ctx) {
      applyPreset(this.graph, this.ctx, preset);
      this.sendConfig();
    }
  }

  setUserSettings(user: UserDetectorSettings): void {
    this.user = user;
    this.sendConfig();
  }

  setInputGain(db: number): void {
    this.inputGainDb = db;
    if (this.graph && this.ctx) setInputGain(this.graph, this.ctx, db);
  }

  /** Silences detection, e.g. while the reference tone plays (RF-U05). */
  setMuted(muted: boolean): void {
    this.post({ type: "mute", value: muted });
  }

  private sendConfig(): void {
    if (!this.preset) return;
    this.post({
      type: "configure",
      settings: {
        windowSize: this.preset.windowSize,
        fMin: this.preset.fMin,
        fMax: this.preset.fMax,
        k: DEFAULT_DETECTOR_SETTINGS.k,
        clarityThreshold: this.user.clarityThreshold,
        gateDb: this.user.gateDb,
      },
    });
  }

  private post(message: ToWorkletMessage): void {
    this.graph?.worklet.port.postMessage(message);
  }

  private async handleVisibility(): Promise<void> {
    if (!this.ctx) return;
    if (document.visibilityState === "hidden" && this.state.status === "running") {
      await this.ctx.suspend();
      this.setState({ ...this.state, status: "suspended" });
    } else if (document.visibilityState === "visible" && this.state.status === "suspended") {
      await this.ctx.resume();
      this.setState({ ...this.state, status: "running" });
    }
  }

  private async teardown(): Promise<void> {
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.analyser?.disconnect();
    this.analyser = null;
    if (this.graph) {
      this.graph.worklet.port.onmessage = null;
      disconnectGraph(this.graph);
      this.graph = null;
    }
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (this.ctx && this.ctx.state !== "closed") await this.ctx.close();
    this.ctx = null;
  }

  private setState(state: EngineState): void {
    this.state = state;
    for (const listener of this.stateListeners) listener(state);
  }
}

let engine: AudioEngine | null = null;

/** Single engine per page (client only). */
export function getEngine(): AudioEngine {
  engine ??= new AudioEngine();
  return engine;
}
