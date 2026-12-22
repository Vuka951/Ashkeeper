import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { MediaResult } from "../../lib/types/chat";

export type SceneTrack = {
  i: number;
  media: MediaResult;
  name: string;
  music: boolean;
  timestamp?: number;
};
type Mix = { ctx: AudioContext; gains: Map<number, GainNode> };
type Mode = "Balanced" | "Music" | "Effects";
export function trackLevel(mode: Mode, music: boolean, volume: number) {
  return mode === "Balanced" || (mode === "Music") === music
    ? volume
    : Math.round(volume * 0.2);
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
  const lastVolume = useRef<Record<number, number>>({});
  const active = useRef<Mix | null>(null);
  const identity = JSON.stringify([
    chat,
    temporary,
    tracks.map((t) => [t.i, t.media.id, t.media.seed, t.timestamp]),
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
        tracks
          .filter(
            (t) =>
              t.media.score === "Danger" &&
              tracks.some((u) => u.media.score === "Explore"),
          )
          .map((t) => [t.i, 0]),
      ),
    );
    focus("Balanced");
    fail("");
    return release;
  }, [identity]);

  function fade(next: Mode, volumes: typeof levels, seconds: number) {
    const mix = active.current;
    if (!mix) return;
    const now = mix.ctx.currentTime;
    for (const t of tracks) {
      const param = mix.gains.get(t.i)?.gain;
      if (!param) continue;
      const value = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(value, now);
      param.linearRampToValueAtTime(
        trackLevel(next, t.music, volumes[t.i] ?? 80) / 100,
        now + seconds,
      );
    }
  }

  async function play() {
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
      const mix = { ctx, gains: new Map<number, GainNode>() };
      session = active.current = mix;
      set("loading");
      await ctx.resume();
      const sources: AudioBufferSourceNode[] = [];
      const compressor = ctx.createDynamicsCompressor();
      compressor.connect(ctx.destination);
      let bytes = 0;
      for (const t of tracks) {
        if (active.current !== mix) return;
        const data = t.media.transient
          ? Uint8Array.from(atob(t.media.transient), (s) => s.charCodeAt(0))
              .buffer
          : await invoke<ArrayBuffer>(
              temporary ? "studio_audio" : "chat_audio",
              { chat, id: t.media.id },
            );
        if (active.current !== mix) return;
        bytes += data.byteLength;
        if (bytes > 96_000_000)
          throw Error("This scene exceeds 96 MB. Play tracks individually.");
        const buffer = await ctx.decodeAudioData(data);
        if (active.current !== mix) return;
        const source = ctx.createBufferSource(),
          gain = ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain).connect(compressor);
        gain.gain.value = trackLevel(mode, t.music, levels[t.i] ?? 80) / 100;
        mix.gains.set(t.i, gain);
        sources.push(source);
      }
      const at = ctx.currentTime + 0.05;
      sources.forEach((s) => s.start(at));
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
  function switchScore(score: "Explore" | "Danger") {
    const next = { ...levels };
    for (const t of tracks)
      if (t.media.score) next[t.i] = t.media.score === score ? 80 : 0;
    change(next);
    fade(mode, next, 2);
  }
  return {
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
