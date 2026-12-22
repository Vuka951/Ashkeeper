import { useLayoutEffect, useRef, useState } from "react";

type Sound = "off" | "fire" | "forest";
type Layer = Exclude<Sound, "off"> | "rain";

// Render short loops once. Different lengths keep rain and the fire from
// repeating in lockstep. Playback needs no timers, worklets, files or network.
function texture(ctx: AudioContext, kind: Layer) {
  const hz = 24000;
  const seconds = kind === "rain" ? 11 : kind === "fire" ? 13 : 17;
  const buffer = ctx.createBuffer(1, hz * seconds, hz);
  const x = buffer.getChannelData(0);
  const noise = () => Math.random() * 2 - 1;
  let bass = 0,
    mid = 0,
    fast = 0;
  let surge = 0,
    target = 0;
  for (let i = 0; i < x.length; i++) {
    const n = noise();
    bass += 0.017 * (n - bass);
    mid += 0.21 * (n - mid);
    fast += 0.68 * (n - fast);
    if (!(i % 9600)) target = Math.random();
    surge += 0.00018 * (target - surge);
    if (kind === "rain") x[i] = (fast - 0.58 * mid) * (0.034 + 0.013 * surge);
    else if (kind === "fire")
      x[i] = (bass * 0.32 + mid * 0.042) * (0.53 + 0.47 * surge);
    else x[i] = (mid - bass) * (0.036 + 0.1 * surge);
  }
  if (kind === "forest") {
    // Distant crickets in small, irregular clusters.
    for (
      let start = hz;
      start < x.length - hz;
      start += Math.floor(hz * (1.1 + Math.random() * 2.9))
    ) {
      const pitch = 2450 + noise() * 460;
      for (let j = 0; j < 4; j++) {
        const at = start + j * 1750;
        for (let i = 0; i < 850; i++) {
          const s = Math.sin((Math.PI * i) / 850);
          x[at + i] += 0.007 * s * s * Math.sin((2 * Math.PI * pitch * i) / hz);
        }
      }
    }
  } else {
    // Brief sparks over low coals, or softer resonant drops over rain.
    const rain = kind === "rain";
    const count = seconds * (rain ? 28 : 10);
    for (let i = 0; i < count; i++) {
      const at = Math.floor(Math.random() * (x.length - 1500));
      const size = Math.random() ** 3;
      const amplitude = rain ? 0.015 + 0.043 * size : 0.031 + 0.16 * size;
      const pitch = ((800 + Math.random() * 2100) * 2 * Math.PI) / hz;
      const decay = 1 - 1 / (34 + size * 158);
      let envelope = amplitude;
      for (let j = 0; j < 1300 && envelope > 0.0001; j++) {
        x[at + j] += envelope * (rain ? Math.sin(j * pitch) : noise());
        envelope *= decay;
      }
    }
  }
  // Soften the loop seam.
  for (let i = 0; i < 128; i++) {
    x[i] *= i / 128;
    x[x.length - 1 - i] *= i / 128;
  }
  return buffer;
}

type Track = { source: AudioBufferSourceNode; gain: GainNode };
type Player = { ctx: AudioContext; tracks: Map<Layer, Track> };

function dispose(player: Player) {
  for (const { source, gain } of player.tracks.values()) {
    source.stop();
    source.disconnect();
    gain.disconnect();
  }
  player.tracks.clear();
  if (player.ctx.state !== "closed") void player.ctx.close().catch(() => {});
}

function mix(player: Player, sound: Sound, rain: boolean, paused: boolean) {
  const { ctx, tracks } = player;
  if (sound !== "off" && !paused) {
    for (const kind of rain ? [sound, "rain" as const] : [sound]) {
      if (tracks.has(kind)) continue;
      const source = ctx.createBufferSource();
      source.buffer = texture(ctx, kind);
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(ctx.destination);
      source.start();
      tracks.set(kind, { source, gain });
    }
  }
  for (const [kind, { gain }] of tracks) {
    const active =
      !paused &&
      sound !== "off" &&
      (sound === kind || (kind === "rain" && rain));
    const level = kind === "rain" ? 0.36 : 0.52;
    // setTargetAtTime continues from the instantaneous value, even on a
    // quick second tap while a fade is still in progress.
    gain.gain.setTargetAtTime(
      active ? level : 0,
      ctx.currentTime,
      active ? 0.09 : 0.014,
    );
  }
}

export function useAmbience(
  sound: Sound,
  rain: boolean,
  paused: boolean,
): string {
  const owner = useRef<Player | null>(null);
  const [error, setError] = useState("");
  useLayoutEffect(
    () => () => {
      if (owner.current) dispose(owner.current);
      owner.current = null;
    },
    [],
  );
  // Layout effects run on the selecting click, before user activation expires.
  useLayoutEffect(() => {
    setError("");
    if ((sound === "off" || paused) && !owner.current) return;
    let live = true;
    let timer: number | undefined;
    const fail = () => {
      if (live) setError("Sound unavailable. Turn ambience off and try again.");
    };
    try {
      const player = (owner.current ??= {
        ctx: new AudioContext(),
        tracks: new Map<Layer, Track>(),
      });
      const { ctx } = player;
      if (sound === "off" || paused) {
        mix(player, sound, false, true);
        timer = window.setTimeout(() => {
          if (!live || owner.current !== player) return;
          if (sound === "off") {
            dispose(player);
            owner.current = null;
          } else if (ctx.state === "running") void ctx.suspend().catch(fail);
        }, 120);
        return () => {
          live = false;
          window.clearTimeout(timer);
        };
      }
      const clear = () => {
        window.removeEventListener("pointerdown", start);
        window.removeEventListener("keydown", start);
      };
      const start = () => {
        void ctx.resume().then(() => {
          if (live && ctx.state === "running") {
            clear();
            setError("");
          }
        }, fail);
      };
      start();
      mix(player, sound, rain, false);
      // A restored preference may need the first interaction to unlock audio.
      if (ctx.state !== "running") {
        window.addEventListener("pointerdown", start);
        window.addEventListener("keydown", start);
        timer = window.setTimeout(() => {
          if (live && ctx.state !== "running")
            setError("Click or press a key to start ambience.");
        }, 850);
      }
      return () => {
        live = false;
        clear();
        window.clearTimeout(timer);
      };
    } catch {
      if (owner.current) dispose(owner.current);
      owner.current = null;
      fail();
      live = false;
    }
  }, [sound, rain, paused]);
  return sound === "off" ? "" : error;
}
