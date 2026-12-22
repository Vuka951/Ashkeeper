import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { MediaResult } from "../../lib/types/chat";
import { layerTiming } from "../../lib/utils/soundscape";
import { stereo } from "../../lib/utils/timeline";

export type SceneTrack = {
  i: number;
  media: MediaResult;
  name: string;
  music: boolean;
  timestamp?: number;
  seconds: number;
};
type Mode = "Balanced" | "Music" | "Effects";
type Layer = "Explore" | "Danger";
type Score = Layer | "Cycle" | undefined;
type Channels = { gain: GainNode; manual?: GainNode; cycle?: GainNode };
type Mix = { ctx: AudioContext; channels: Map<number, Channels> };

export function sceneTiming(t: SceneTrack, tracks: SceneTrack[]) {
  return layerTiming(
    t.media.soundLayer,
    t.seconds,
    Math.max(...tracks.map((x) => x.seconds)),
  );
}
export function trackLevel(mode: Mode, music: boolean, volume: number) {
  return mode === "Balanced" || (mode === "Music") === music
    ? volume
    : Math.round(volume * 0.2);
}
export function scoreDuration(bpm = 96) {
  // Sixteen 4/4 bars. Explore and Danger each take eight, with a one-bar fade.
  return (64 * 60) / (bpm >= 40 && bpm <= 240 ? bpm : 96);
}
export function scoreLevel(layer: Layer, phase: number) {
  const bar = phase * 16;
  const blend = bar < 7 ? 0 : bar < 8 ? bar - 7 : bar < 15 ? 1 : 16 - bar;
  return layer === "Explore"
    ? Math.cos((blend * Math.PI) / 2)
    : Math.sin((blend * Math.PI) / 2);
}
export function sceneAudio(t: SceneTrack, chat: string, temporary: boolean) {
  return t.media.transient
    ? Uint8Array.from(atob(t.media.transient), (s) => s.charCodeAt(0)).buffer
    : invoke<ArrayBuffer>(temporary ? "studio_audio" : "chat_audio", {
        chat,
        id: t.media.id,
      });
}

function ramp(param: AudioParam, target: number, now: number, seconds: number) {
  const value = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(value, now);
  param.linearRampToValueAtTime(target, now + seconds);
}

// Both playback and file export share the same graph. Loop gain envelopes on
// the audio clock so muted layers remain aligned even with a hidden WebView.
async function connect(
  ctx: BaseAudioContext,
  tracks: SceneTrack[],
  chat: string,
  temporary: boolean,
  mode: Mode,
  levels: Record<number, number>,
  score: Score,
  duration: number,
  cancelled: () => boolean,
) {
  const sources: AudioBufferSourceNode[] = [];
  const cues = new Map<AudioBufferSourceNode, number>();
  const compressor = ctx.createDynamicsCompressor();
  compressor.connect(ctx.destination);
  const channels = new Map<number, Channels>();
  const envelopes = new Map<Layer, AudioBufferSourceNode>();
  function envelope(layer: Layer) {
    const existing = envelopes.get(layer);
    if (existing) return existing;
    const source = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, Math.round(duration * 8000), 8000);
    const curve = buffer.getChannelData(0);
    for (let i = 0; i < curve.length; i++)
      curve[i] = scoreLevel(layer, i / curve.length);
    source.buffer = buffer;
    source.loop = true;
    sources.push(source);
    envelopes.set(layer, source);
    return source;
  }
  let bytes = 0;
  for (const t of tracks) {
    if (cancelled()) return;
    const data = await sceneAudio(t, chat, temporary);
    if (cancelled()) return;
    bytes += data.byteLength;
    if (bytes > 96000000)
      throw Error("This scene exceeds 96 MB. Play tracks individually.");
    const buffer = await ctx.decodeAudioData(data);
    if (cancelled()) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const timing = sceneTiming(t, tracks);
    source.loop = timing.loop;
    if (!timing.loop) cues.set(source, timing.start);
    const gain = ctx.createGain();
    gain.gain.value =
      trackLevel(mode, t.music, levels[t.i] ?? timing.level) / 100;
    source.connect(gain);
    const lane: Channels = { gain };
    if (score && t.media.score) {
      // Manual and cycling gains are independent of the listener’s track levels.
      const manual = ctx.createGain(),
        cycle = ctx.createGain(),
        automation = ctx.createGain();
      manual.gain.value = +(score === t.media.score);
      cycle.gain.value = +(score === "Cycle");
      automation.gain.value = 0;
      envelope(t.media.score).connect(automation.gain);
      gain.connect(manual).connect(compressor);
      gain.connect(automation).connect(cycle).connect(compressor);
      lane.manual = manual;
      lane.cycle = cycle;
    } else gain.connect(compressor);
    channels.set(t.i, lane);
    sources.push(source);
  }
  const at = ctx.currentTime + (ctx instanceof OfflineAudioContext ? 0 : 0.05);
  sources.forEach((s) => s.start(at + (cues.get(s) ?? 0)));
  return channels;
}
export function useSceneMix(
  tracks: SceneTrack[],
  chat: string,
  temporary: boolean,
) {
  const [state, set] = useState<"idle" | "loading" | "playing" | "paused">(
    "idle",
  );
  const [levels, change] = useState<Record<number, number>>({});
  const [mode, focus] = useState<Mode>("Balanced");
  const [error, fail] = useState("");
  const initial =
    tracks.some((t) => t.media.score === "Explore") &&
    tracks.some((t) => t.media.score === "Danger")
      ? "Explore"
      : undefined;
  const duration = scoreDuration(
    tracks.find((t) => t.media.score)?.media.tempo,
  );
  const [score, select] = useState<Score>(initial);
  const lastVolume = useRef<Record<number, number>>({});
  const active = useRef<Mix | null>(null);
  const identity = JSON.stringify([
    chat,
    temporary,
    tracks.map((t) => [
      t.i,
      t.media.id,
      t.media.seed,
      t.timestamp,
      t.media.score,
      t.media.tempo,
      t.media.soundLayer,
      t.seconds,
    ]),
  ]);
  function release() {
    const mix = active.current;
    active.current = null;
    if (mix) void mix.ctx.close().catch(() => {});
  }
  useEffect(() => {
    set("idle");
    lastVolume.current = {};
    change(
      Object.fromEntries(
        tracks.map((t) => [t.i, sceneTiming(t, tracks).level]),
      ),
    );
    focus("Balanced");
    select(initial);
    fail("");
    const stop = () => {
      release();
      set("idle");
    };
    const interrupt = (e: Event) => {
      if ((e as CustomEvent).detail !== active) stop();
    };
    document.addEventListener("ashkeeper-stop-scenes", interrupt);
    return () => {
      document.removeEventListener("ashkeeper-stop-scenes", interrupt);
      release();
    };
  }, [identity]);
  useEffect(() => {
    document.dispatchEvent(new Event("ashkeeper-media"));
    return () =>
      queueMicrotask(() =>
        document.dispatchEvent(new Event("ashkeeper-media")),
      );
  }, [state]);
  function fade(next: Mode, volumes: typeof levels, seconds: number) {
    const mix = active.current;
    if (!mix) return;
    const now = mix.ctx.currentTime;
    for (const t of tracks) {
      const param = mix.channels.get(t.i)?.gain.gain;
      if (param)
        ramp(
          param,
          trackLevel(next, t.music, volumes[t.i] ?? 80) / 100,
          now,
          seconds,
        );
    }
  }

  async function play() {
    document.dispatchEvent(
      new CustomEvent("ashkeeper-stop-scenes", { detail: active }),
    );
    const current = active.current;
    fail("");
    if (current && state === "loading") {
      release();
      set("idle");
      return;
    }
    let session = current;
    try {
      if (current) {
        if (state === "playing") {
          await current.ctx.suspend();
          if (active.current === current) set("paused");
        } else {
          await current.ctx.resume();
          if (active.current === current) set("playing");
        }
        return;
      }
      const ctx = new AudioContext();
      const mix: Mix = { ctx, channels: new Map() };
      session = active.current = mix;
      set("loading");
      await ctx.resume();
      const channels = await connect(
        ctx,
        tracks,
        chat,
        temporary,
        mode,
        levels,
        score,
        duration,
        () => active.current !== mix,
      );
      if (active.current !== mix || !channels) return;
      mix.channels = channels;
      set("playing");
    } catch (e) {
      if (active.current === session) {
        release();
        set("idle");
        fail(String(e));
      }
    }
  }
  function adjust(i: number, n: number) {
    if (n === 0 && (levels[i] ?? 80) > 0)
      lastVolume.current[i] = levels[i] ?? 80;
    const next = { ...levels, [i]: n };
    change(next);
    fade(mode, next, 0.06);
  }
  function transition(next: Mode) {
    focus(next);
    fade(next, levels, 1.5);
  }
  function mute(i: number) {
    adjust(i, (levels[i] ?? 80) > 0 ? 0 : (lastVolume.current[i] ?? 80));
  }
  function switchScore(next: Score) {
    select(next);
    const mix = active.current;
    if (!mix) return;
    const now = mix.ctx.currentTime;
    for (const t of tracks) {
      const lane = mix.channels.get(t.i);
      if (!lane?.manual || !lane.cycle) continue;
      ramp(lane.manual.gain, +(t.media.score === next), now, 2);
      ramp(lane.cycle.gain, +(next === "Cycle"), now, 2);
    }
  }
  async function render() {
    const seconds =
      score === "Cycle" ? duration : Math.max(...tracks.map((t) => t.seconds));
    if (!(seconds > 0 && seconds <= 360))
      throw Error("Choose a scene up to six minutes long.");
    const ctx = new OfflineAudioContext(2, Math.round(seconds * 44100), 44100);
    await connect(
      ctx,
      tracks,
      chat,
      temporary,
      mode,
      levels,
      score,
      duration,
      () => false,
    );
    const rendered = await ctx.startRendering();
    const data = new Float32Array(rendered.length * 2);
    for (let ch = 0; ch < 2; ch++) {
      const samples = rendered.getChannelData(ch);
      for (let j = 0; j < samples.length; j++) data[2 * j + ch] = samples[j];
    }
    return stereo(data);
  }
  return {
    score,
    duration,
    render,
    switchScore,
    play,
    error,
    state,
    levels,
    adjust,
    mute,
    mode,
    transition,
  };
}
