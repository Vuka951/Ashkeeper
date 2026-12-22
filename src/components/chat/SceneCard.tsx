import { useSceneMix, trackLevel, sceneTiming } from "./useSceneMix";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Archive, Play, Pause, Volume1, Volume2, VolumeX } from "lucide-react";
import { ACTION, ICON, BUTTON } from "../../lib/constants/styles";
import type { Message } from "../../lib/types/chat";
import { exportFile } from "../../lib/utils/export";
import { renderMap } from "../canvas/mapRender";

const decode = (b: string) => Uint8Array.from(atob(b), (s) => s.charCodeAt(0));
export default function SceneCard({
  messages,
  start,
  chat,
  temporary,
}: {
  messages: Message[];
  start: number;
  chat: string;
  temporary: boolean;
}) {
  const parts = [messages[start]];
  for (
    let i = start + 2;
    i < messages.length && messages[i - 1]?.continuation && messages[i].tool;
    i += 2
  )
    parts.push(messages[i]);
  const tracks = parts.flatMap((m, i) =>
    m.media?.kind === "audio"
      ? [
          {
            i: i * 2 + start,
            name: m.media.prompt,
            media: m.media,
            music: m.audio?.[0]?.kind === "music",
            timestamp: m.timestamp,
            seconds: m.audio?.[0]?.seconds ?? 0,
          },
        ]
      : [],
  );
  const {
    score,
    duration,
    render,
    switchScore,
    play,
    state,
    error,
    levels,
    adjust,
    mute,
    mode,
    transition,
  } = useSceneMix(tracks, chat, temporary);
  const playing = state === "playing";
  const loading = state === "loading";
  const bounce = useMutation({
    gcTime: 0,
    mutationFn: async () => exportFile("wav", await render()),
  });
  const bundle = useMutation({
    mutationFn: async () => {
      const { zipSync, strToU8 } = await import("fflate");
      const files: Record<string, Uint8Array> = {};
      let bytes = 0;
      function add(name: string, data: Uint8Array) {
        bytes += data.byteLength;
        if (bytes > 73_000_000)
          throw Error("This scene exceeds 73 MB. Save tracks separately.");
        files[name] = data;
      }
      add(
        "Scene.md",
        strToU8(
          parts
            .map((p, i) => "## " + (i + 1) + "\n\n" + p.content)
            .join("\n\n"),
        ),
      );
      for (const [i, p] of parts.entries()) {
        const key = String(i + 1);
        if (p.map) {
          add(key + "-map.json", strToU8(JSON.stringify(p.map, null, 2)));
          const floors = new Set([
            p.map.floor ?? 0,
            ...(p.map.network?.nodes.map((n) => n.level ?? 0) ?? []),
          ]);
          for (const floor of floors)
            for (const mode of ["player", "gm"] as const)
              add(
                key +
                  (floors.size > 1 ? "-floor-" + floor : "") +
                  "-" +
                  mode +
                  ".png",
                decode(
                  renderMap({ ...p.map, floor }, mode)
                    .toDataURL()
                    .split(",")[1],
                ),
              );
        }
        if (p.media?.kind === "image" && p.images?.[0]) {
          const im = p.images[0];
          add(
            key + ".png",
            decode(
              im.png ??
                (await invoke<string>("chat_image", { chat, id: im.id })),
            ),
          );
        }
        if (p.media?.lyrics) add(key + "-lyrics.txt", strToU8(p.media.lyrics));
        if (p.media?.kind === "audio")
          add(
            key + ".wav",
            p.media.transient
              ? decode(p.media.transient)
              : new Uint8Array(
                  await invoke<ArrayBuffer>(
                    temporary ? "studio_audio" : "chat_audio",
                    { chat, id: p.media.id },
                  ),
                ),
          );
      }
      add(
        "mix.json",
        strToU8(
          JSON.stringify(
            tracks.map((t) => ({
              file: (t.i - start) / 2 + 1 + ".wav",
              volume:
                score &&
                score !== "Cycle" &&
                t.media.score &&
                t.media.score !== score
                  ? 0
                  : trackLevel(mode, t.music, levels[t.i] ?? 80),
              layer: t.media.score ?? t.media.soundLayer,
              score,
              cycleSeconds: score === "Cycle" ? duration : undefined,
              level: levels[t.i] ?? 80,
              prompt: t.name,
              focus: mode,
              loop: sceneTiming(t, tracks).loop,
              start: sceneTiming(t, tracks).start,
            })),
            null,
            2,
          ),
        ),
      );
      return exportFile(
        "zip",
        new Blob([zipSync(files, { level: 0 }).buffer as ArrayBuffer]),
      );
    },
  });
  if (parts.length < 2) return null;
  return (
    <section
      aria-label="Scene"
      data-scene-playing={playing || loading}
      className="rounded-xl border border-edge p-3 space-y-2 bg-sidebar"
    >
      <div className="flex flex-wrap gap-2 items-center">
        {tracks.length > 0 && (
          <button
            className={ACTION}
            onClick={play}
            title={
              tracks.some((t) => t.media.soundLayer === "Cue")
                ? "Loop music and ambience with a single timed effect"
                : "Loop this scene’s audio together"
            }
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {loading
              ? "Cancel loading"
              : playing
                ? "Pause scene"
                : state === "paused"
                  ? "Resume scene"
                  : "Play scene"}
          </button>
        )}
        <button
          className={BUTTON + " min-h-control text-ember"}
          title="Save text, images, player and GM maps and audio together"
          disabled={bundle.isPending}
          onClick={() => bundle.mutate()}
        >
          <Archive size={16} />{" "}
          {bundle.isPending ? "Packing…" : "Export scene ZIP"}
        </button>
      </div>
      {parts.some((p) => p.map) && (
        <p className="text-caption text-muted">
          Includes GM secrets. Share only the player map with players.
        </p>
      )}
      {score && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="group"
          aria-label="Score playback"
        >
          {(["Explore", "Danger", "Cycle"] as const).map((item) => (
            <button
              key={item}
              className={BUTTON + " min-h-control px-2 aria-pressed:bg-hover"}
              disabled={loading}
              aria-pressed={score === item}
              title={
                item === "Cycle"
                  ? "Alternate themes every eight bars with a one-bar crossfade"
                  : "Crossfade the scene over two seconds"
              }
              onClick={() => switchScore(item)}
            >
              {item}
            </button>
          ))}
        </div>
      )}
      {!!tracks.length && (
        <details className="text-sm space-y-1">
          <summary
            className="text-ember cursor-pointer"
            title="Adjust volume and focus for individual scene tracks"
          >
            Mix · {tracks.length} {tracks.length === 1 ? "track" : "tracks"}
          </summary>
          {tracks.some((t) => t.music) && tracks.some((t) => !t.music) && (
            <div
              className="flex flex-wrap gap-3 text-sm"
              role="group"
              aria-label="Scene focus"
            >
              {(["Balanced", "Music", "Effects"] as const).map((item) => (
                <button
                  key={item}
                  disabled={loading}
                  className={BUTTON + " min-h-control aria-pressed:text-ember"}
                  title={
                    item === "Balanced"
                      ? "Restore the full mix"
                      : "Fade other tracks to 20% over 1.5 seconds"
                  }
                  aria-pressed={mode === item}
                  onClick={() => transition(item)}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
          <fieldset disabled={loading} className="min-w-0">
            {tracks.map((t) => {
              const volume = levels[t.i] ?? 80;
              return (
                <div key={t.i} className="flex items-center gap-1 text-sm">
                  <span className="flex-1 truncate" title={t.name}>
                    {t.media.soundLayer && (
                      <strong>
                        {t.media.soundLayer}
                        {t.media.soundLayer === "Cue"
                          ? " at " + sceneTiming(t, tracks).start + "s"
                          : ""}{" "}
                        ·{" "}
                      </strong>
                    )}
                    {t.name}
                  </span>
                  <button
                    className={ICON}
                    title={volume ? "Mute" : "Unmute"}
                    onClick={() => mute(t.i)}
                  >
                    {volume ? <Volume2 size={16} /> : <VolumeX size={16} />}
                  </button>
                  <button
                    className={ICON}
                    title="Quieter"
                    disabled={!volume}
                    onClick={() => adjust(t.i, Math.max(0, volume - 10))}
                  >
                    <Volume1 size={15} />
                  </button>
                  <span className="w-10 tabular-nums text-center">
                    {volume}%
                  </span>
                  <button
                    className={ICON}
                    title="Louder"
                    disabled={volume === 100}
                    onClick={() => adjust(t.i, Math.min(100, volume + 10))}
                  >
                    +
                  </button>
                </div>
              );
            })}
          </fieldset>
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={bounce.isPending || loading}
            title={
              score === "Cycle"
                ? "Export one complete Explore and Danger cycle"
                : "Export this mix from the start through the longest track"
            }
            onClick={() => bounce.mutate()}
          >
            {bounce.isPending ? "Mixing…" : "Save mix WAV"}
          </button>
          {bounce.data && <span role="status"> Mix saved</span>}
          {bounce.error && <p role="alert">{String(bounce.error)}</p>}
        </details>
      )}
      {(bundle.error || error) && (
        <p role="alert">{String(bundle.error || error)}</p>
      )}
    </section>
  );
}
