import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { waveform } from "../../lib/queries/useStudio";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import type { Message } from "../../lib/types/chat";
import Sheet from "../shared/Sheet";
export type PlayAction = (
  m: Message,
  action: "studio" | "variation" | "instrumental",
) => void;
export default function AudioTools({
  message,
  source,
  url,
  chat,
  act,
}: {
  message: Message;
  source: ArrayBuffer;
  url: string;
  chat?: string;
  act: PlayAction;
}) {
  const audio = message.audio![0];
  const [loop, repeat] = useState(false),
    [editing, edit] = useState(false);
  const peaks = useMemo(
    () => (source.byteLength >= 44 ? waveform(source) : []),
    [source],
  );
  const [settings, set] = useState({
    start: 0,
    end: audio.seconds,
    format: "wav",
    speed: 1,
    repeats: 1,
    fade: false,
    denoise: false,
    normalize: false,
    trim: false,
  });
  const [time, tick] = useState(0);
  const lines =
    message.media?.lyrics
      ?.split(/\n/)
      .filter((l) => l.trim() && !/^\s*\[/.test(l)) ?? [];
  const format = settings.format;
  const save = useMutation({
    mutationFn: () =>
      invoke<boolean>("export_audio", {
        options: {
          ...settings,
          id: audio.id,
          chat: chat ?? null,
          repeats: format === "srt" ? 1 : settings.repeats,
        },
      }),
  });
  return (
    <div className="space-y-2">
      <svg
        className="h-10 w-full text-ember"
        aria-hidden="true"
        viewBox="0 0 480 48"
        preserveAspectRatio="none"
      >
        {peaks.map((v, i) => (
          <rect
            key={i}
            x={i * 3}
            width={2}
            y={23 - 22 * v}
            height={2 + 44 * v}
            fill="currentColor"
          />
        ))}
      </svg>
      <audio
        aria-label="Generated audio"
        onTimeUpdate={(e) => tick(e.currentTarget.currentTime)}
        controls
        loop={loop}
        preload="metadata"
        className="w-full"
        src={url}
      />
      {!!lines.length && (
        <p title="Estimated lyric position" className="text-sm text-ember">
          {lines[Math.floor((time / audio.seconds) * lines.length)]}
        </p>
      )}
      <div className="flex flex-wrap gap-3 text-ember text-sm">
        <button
          className={BUTTON + " min-h-control"}
          aria-pressed={loop}
          onClick={() => repeat(!loop)}
        >
          {loop ? "Loop on" : "Loop off"}
        </button>
        <button
          className={BUTTON + " min-h-control"}
          disabled={!!message.media?.transient}
          onClick={() => act(message, "studio")}
        >
          Open in Studio
        </button>
        <button
          className={BUTTON + " min-h-control"}
          onClick={() => act(message, "variation")}
        >
          Make variation
        </button>
        {message.media?.lyrics && (
          <button
            className={BUTTON + " min-h-control"}
            onClick={() => act(message, "instrumental")}
          >
            Instrumental variation
          </button>
        )}
        <button
          className={BUTTON + " min-h-control"}
          disabled={!!message.media?.transient}
          onClick={() => edit(true)}
        >
          Trim and export
        </button>
      </div>
      {editing && (
        <Sheet
          title="Trim and export"
          description="Export a separate file with local FFmpeg. Whisper creates estimated timestamps from recognised speech. Singing can be missed."
          close={() => {
            if (!save.isPending) edit(false);
          }}
        >
          <fieldset className="space-y-3 text-sm" disabled={save.isPending}>
            <label className="block">
              Output format
              <select
                className={LABELED_FIELD}
                value={format}
                onChange={(e) => set({ ...settings, format: e.target.value })}
              >
                {["wav", "mp3", "flac", "m4a", "ogg", "srt"].map((f) => (
                  <option key={f} value={f}>
                    {f === "srt"
                      ? "SRT · Whisper"
                      : f === "m4a"
                        ? "AAC · M4A"
                        : f.toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["start", "end", "speed", "repeats"] as const).map((k, i) =>
                k === "repeats" && format === "srt" ? null : (
                  <label key={k}>
                    {
                      ["Start (seconds)", "End (seconds)", "Speed", "Repeats"][
                        i
                      ]
                    }
                    <input
                      type="number"
                      step={i === 3 ? 1 : 0.1}
                      min={[0, 0.1, 0.5, 1][i]}
                      max={[audio.seconds, audio.seconds, 2, 100][i]}
                      value={settings[k]}
                      className={LABELED_FIELD}
                      onChange={(e) =>
                        set({ ...settings, [k]: Number(e.target.value) })
                      }
                    />
                  </label>
                ),
              )}
            </div>
            {(["fade", "normalize", "denoise", "trim"] as const).map((k, i) => (
              <label key={k} className="flex gap-2 items-center">
                <input
                  type="checkbox"
                  className={CHECKBOX}
                  checked={settings[k]}
                  onChange={(e) => set({ ...settings, [k]: e.target.checked })}
                />
                {
                  [
                    "Fade edges",
                    "Normalise loudness",
                    "Reduce background noise",
                    "Remove silence",
                  ][i]
                }
              </label>
            ))}
            <button
              className={ACTION}
              disabled={
                settings.start >= settings.end || settings.end > audio.seconds
              }
              onClick={() => save.mutate()}
            >
              {save.isPending ? "Exporting…" : "Export copy"}
            </button>
            {save.error && <p role="alert">{String(save.error)}</p>}
            {save.data && <p role="status">Copy saved</p>}
          </fieldset>
        </Sheet>
      )}
    </div>
  );
}
