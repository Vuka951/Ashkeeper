import { useState, useRef, useEffect } from "react";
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
      ? [{ i: i * 2 + start, name: m.media.prompt }]
      : [],
  );
  const [playing, set] = useState(false),
    [error, fail] = useState(""),
    [levels, change] = useState<Record<number, number>>({});
  const active = useRef<HTMLAudioElement[]>([]);
  function stop() {
    for (const a of active.current) {
      a.pause();
      a.loop = false;
    }
    active.current = [];
  }
  useEffect(() => () => stop(), []);
  const find = (n: number) =>
    document.querySelector<HTMLAudioElement>(
      '[data-message="' + n + '"] audio',
    );
  async function play() {
    if (playing) {
      stop();
      set(false);
      return;
    }
    fail("");
    try {
      const clips = tracks.map((t) => {
        const el = find(t.i);
        if (!el) throw Error("Scroll to each track once to load the audio.");
        return el;
      });
      active.current = clips;
      set(true);
      await Promise.all(
        clips.map((el, i) => {
          el.loop = true;
          el.currentTime = 0;
          el.volume = (levels[tracks[i].i] ?? 80) / 100;
          return el.play();
        }),
      );
    } catch (e) {
      stop();
      set(false);
      fail(String(e));
    }
  }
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
          for (const mode of ["player", "gm"] as const)
            add(
              key + "-" + mode + ".png",
              decode(renderMap(p.map, mode).toDataURL().split(",")[1]),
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
              volume: levels[t.i] ?? 80,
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
      className="rounded-xl border border-edge p-3 space-y-2 bg-sidebar"
    >
      <div className="flex flex-wrap gap-2 items-center">
        {tracks.length > 0 && (
          <button
            className={ACTION}
            onClick={play}
            title="Loop this scene’s audio together"
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? "Pause scene" : "Play scene"}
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
      {tracks.map((t) => {
        const volume = levels[t.i] ?? 80;
        const adjust = (n: number) => {
          const a = find(t.i);
          if (a) a.volume = n / 100;
          change({ ...levels, [t.i]: n });
        };
        return (
          <div key={t.i} className="flex items-center gap-1 text-sm">
            <span className="flex-1 truncate" title={t.name}>
              {t.name}
            </span>
            <button
              className={ICON}
              title={volume ? "Mute" : "Unmute"}
              onClick={() => adjust(volume ? 0 : 80)}
            >
              {volume ? <Volume2 size={16} /> : <VolumeX size={16} />}
            </button>
            <button
              className={ICON}
              title="Quieter"
              disabled={!volume}
              onClick={() => adjust(Math.max(0, volume - 10))}
            >
              <Volume1 size={15} />
            </button>
            <span className="w-10 tabular-nums text-center">{volume}%</span>
            <button
              className={ICON}
              title="Louder"
              disabled={volume === 100}
              onClick={() => adjust(Math.min(100, volume + 10))}
            >
              +
            </button>
          </div>
        );
      })}
      {(bundle.error || error) && (
        <p role="alert">{String(bundle.error || error)}</p>
      )}
    </section>
  );
}
