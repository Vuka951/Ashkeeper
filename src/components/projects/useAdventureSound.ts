import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { LinkedMedia } from "../../lib/utils/adventureMedia";

type Event = "arrival" | "turn" | "low" | "high";
export function diceEvent(value: number, sides: number): Event {
  return value <= Math.max(1, Math.floor(sides / 4))
    ? "low"
    : value > Math.floor((sides * 3) / 4)
      ? "high"
      : "turn";
}
export function eventMix(event: Event, count: number) {
  const levels = {
    arrival: [0.42, 0.34],
    turn: [0.32, 0.42],
    low: [0.64, 0.15],
    high: [0.23, 0.54],
  };
  const [music, ambience] = levels[event];
  return {
    music,
    ambience,
    cue:
      !count || event === "arrival"
        ? undefined
        : event === "low"
          ? 0
          : event === "high"
            ? Math.min(1, count - 1)
            : Math.min(2, count - 1),
  };
}
type Layer = { source: AudioBufferSourceNode; gain: GainNode };
type Session = {
  ctx: AudioContext;
  master: GainNode;
  music?: Layer;
  ambience?: Layer;
  cue?: Layer;
  scene: number;
  event: number;
};
function fade(
  layer: Layer | undefined,
  volume: number,
  duration: number,
  reset?: number,
) {
  if (!layer) return;
  const now = layer.gain.context.currentTime;
  const param = layer.gain.gain,
    value = param.value;
  param.cancelScheduledValues(now);
  param.setValueAtTime(value, now);
  param.linearRampToValueAtTime(volume, now + duration);
  if (reset !== undefined) {
    param.setValueAtTime(volume, now + duration + 3);
    param.linearRampToValueAtTime(reset, now + duration + 5);
  }
}
function retire(layer: Layer | undefined) {
  if (layer) {
    fade(layer, 0, 0.7);
    layer.source.stop(layer.source.context.currentTime + 0.72);
  }
}
export function useAdventureSound(
  place: LinkedMedia,
  allowed: number[],
  session: string,
) {
  const ref = useRef<Session | null>(null);
  const [playing, set] = useState(false),
    [muted, silence] = useState(false),
    [error, fail] = useState("");
  const music =
    place.music && allowed.includes(place.music) ? place.music : undefined;
  const ambience =
    place.ambience && allowed.includes(place.ambience)
      ? place.ambience
      : undefined;
  const cues = (place.cues ?? []).map((id) =>
    allowed.includes(id) ? id : undefined,
  );
  const key = JSON.stringify([place.id, music, ambience, cues]);
  function release() {
    const live = ref.current;
    ref.current = null;
    if (live) void live.ctx.close().catch(() => {});
  }
  function stop() {
    release();
    set(false);
    silence(false);
    fail("");
  }
  useEffect(() => {
    stop();
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      release();
    };
  }, [session]);
  async function layer(
    live: Session,
    id: number,
    loop: boolean,
    valid: () => boolean,
  ) {
    const bytes = await invoke<ArrayBuffer>("studio_audio", { id });
    if (!valid()) return;
    if (bytes.byteLength > 64000000) throw Error("Track too long");
    const buffer = await live.ctx.decodeAudioData(bytes);
    if (!valid()) return;
    const source = live.ctx.createBufferSource(),
      gain = live.ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = 0;
    source.connect(gain).connect(live.master);
    source.start();
    if (!loop)
      source.stop(live.ctx.currentTime + Math.min(buffer.duration, 10));
    return { source, gain };
  }
  function arrive(live: Session) {
    const token = ++live.scene;
    ++live.event;
    fail("");
    const valid = () => ref.current === live && live.scene === token;
    retire(live.cue);
    live.cue = undefined;
    for (const role of ["music", "ambience"] as const) {
      retire(live[role]);
      live[role] = undefined;
      const id = role === "music" ? music : ambience;
      if (!id) continue;
      void layer(live, id, true, valid)
        .then((track) => {
          if (!valid()) return;
          live[role] = track;
          fade(track, eventMix("arrival", 0)[role], 0.8);
        })
        .catch(() => {
          if (valid()) fail("A linked recording is unavailable.");
        });
    }
  }
  useEffect(() => {
    if (ref.current) arrive(ref.current);
  }, [key]);
  async function start() {
    if (ref.current) return;
    let session: Session | undefined;
    try {
      const ctx = new AudioContext(),
        master = ctx.createGain();
      const live = { ctx, master, scene: 0, event: 0 };
      session = live;
      ref.current = live;
      master.gain.value = 0.8;
      master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      set(true);
      await ctx.resume();
      if (ref.current === live) arrive(live);
    } catch {
      if (session && session !== ref.current) return;
      stop();
      fail("Audio could not start. Try again.");
    }
  }
  function mute() {
    const live = ref.current;
    if (!live) return;
    live.master.gain.setTargetAtTime(
      muted ? 0.8 : 0,
      live.ctx.currentTime,
      0.015,
    );
    silence(!muted);
  }
  function react(event: Event) {
    const live = ref.current;
    if (!live) return;
    const token = ++live.event;
    const target = eventMix(event, cues.length),
      base = eventMix("arrival", 0);
    fade(live.music, target.music, 0.25, base.music);
    fade(live.ambience, target.ambience, 0.25, base.ambience);
    retire(live.cue);
    live.cue = undefined;
    const cueId = target.cue === undefined ? undefined : cues[target.cue];
    if (cueId === undefined) return;
    const valid = () => ref.current === live && live.event === token;
    void layer(live, cueId, false, valid)
      .then((track) => {
        if (!valid()) return;
        live.cue = track;
        fade(track, 0.48, 0.015);
      })
      .catch(() => {
        if (valid()) fail("A linked cue is unavailable.");
      });
  }
  return {
    playing,
    muted,
    start,
    stop,
    mute,
    react,
    error,
    available: !!(music || ambience || cues.some(Boolean)),
  };
}
