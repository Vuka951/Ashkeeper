import SongTools from "../studio/SongTools";
import {
  lyricsText,
  syncedLyrics,
  matchWords,
} from "../../lib/utils/songEdits";
import { exportFile } from "../../lib/utils/export";
import { useMemo, useRef, useState } from "react";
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
import Sheet, { InlineSheet } from "../shared/Sheet";
export type PlayAction = (
  m: Message,
  action: "studio" | "variation" | "instrumental",
  engine?: import("../../lib/utils/toolPreferences").MusicEngine,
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
  const player = useRef<HTMLAudioElement>(null);
  const audition = useRef(false);
  const [previewError, report] = useState("");
  const [time, tick] = useState(0);
  const lines = useMemo(
    () => lyricsText(message.media?.lyrics ?? ""),
    [message.media?.lyrics],
  );
  const [marks, mark] = useState<number[]>([]);
  const [lyricError, lyricFail] = useState("");
  const [auto, automatic] = useState(false);
  const align = useMutation({
    gcTime: 0,
    mutationFn: async () =>
      matchWords(
        lines,
        await invoke<[string, number][]>("song_words", {
          id: audio.id,
          chat: chat ?? null,
        }),
        audio.seconds,
      ),
    onSuccess: (starts) => {
      mark(starts);
      automatic(true);
      lyricFail("");
      subtitle.reset();
    },
  });
  const synced = marks.length === lines.length;
  const index = synced
    ? marks.findLastIndex((t) => t <= time)
    : Math.floor((time / audio.seconds) * lines.length);
  const subtitle = useMutation({
    mutationFn: () =>
      exportFile("srt", syncedLyrics(lines, marks, audio.seconds)),
  });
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
        ref={player}
        aria-label="Generated audio"
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (audition.current && el.currentTime >= settings.end) {
            audition.current = false;
            el.pause();
            el.playbackRate = 1;
          }
          tick(el.currentTime);
        }}
        onPause={(e) => {
          if (audition.current) {
            audition.current = false;
            e.currentTarget.playbackRate = 1;
          }
        }}
        controls
        loop={loop}
        preload="metadata"
        className="w-full"
        src={url}
      />
      {!!lines.length && (
        <details className="text-sm text-ember">
          <summary
            className="cursor-pointer"
            title="Mark lyric starts as you listen"
          >
            {lines[index] || "♪"} · {synced ? "Synced" : "Sync lyrics"}
          </summary>
          <div className="flex flex-wrap items-center gap-3">
            {!marks.length && !message.media?.transient && (
              <button
                className={BUTTON + " min-h-control"}
                title="Match every lyric line against words heard by local Whisper"
                disabled={align.isPending}
                onClick={() => align.mutate()}
              >
                {align.isPending ? "Listening…" : "Sync with Whisper"}
              </button>
            )}
            {!synced && (
              <button
                className={ACTION}
                disabled={align.isPending}
                title="Play the song and tap as this line begins"
                onClick={() => {
                  const t = player.current?.currentTime ?? 0;
                  align.reset();
                  lyricFail("");
                  if (
                    Math.round(t * 1000) >
                      Math.round((marks.at(-1) ?? -1) * 1000) &&
                    Math.round(t * 1000) < audio.seconds * 1000
                  )
                    mark([...marks, t]);
                  else
                    lyricFail("Seek after the last mark and before the end.");
                }}
              >
                Mark {marks.length + 1} · {lines[marks.length]}
              </button>
            )}
            {!!marks.length && (
              <button
                className={BUTTON + " min-h-control"}
                title="Remove the last timestamp"
                onClick={() => {
                  mark(marks.slice(0, -1));
                  lyricFail("");
                  align.reset();
                  subtitle.reset();
                }}
              >
                Undo mark
              </button>
            )}
            {marks.length > 0 && (
              <button
                className={BUTTON + " min-h-control"}
                onClick={() => {
                  mark([]);
                  automatic(false);
                  lyricFail("");
                  align.reset();
                  subtitle.reset();
                }}
              >
                Reset timing
              </button>
            )}
            {synced && (
              <button
                className={ACTION}
                disabled={subtitle.isPending}
                onClick={() => subtitle.mutate()}
              >
                Save synced SRT
              </button>
            )}
          </div>
          <p className="text-caption text-muted">
            {synced
              ? auto
                ? "Whisper estimates. Check before saving."
                : "Line starts follow your marks."
              : "Timing is estimated. Tap at the start of each line as it plays."}
          </p>
          {subtitle.error && <p role="alert">{String(subtitle.error)}</p>}
          {subtitle.data && <p role="status">Synced lyrics saved</p>}
          {(lyricError || align.error) && (
            <p role="alert">{lyricError || String(align.error)}</p>
          )}
        </details>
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
      {audio.kind === "music" && audio.seconds <= 120 && message.media && (
        <SongTools
          key={audio.id}
          song={message.media}
          chat={chat}
          source={source}
        />
      )}
      {editing && (
        <InlineSheet.Provider
          value={localStorage.getItem("creation.mode") !== "Manual"}
        >
          <Sheet
            title="Trim and export"
            description="Export a separate file with local FFmpeg. Whisper creates estimated timestamps from recognised speech. Singing can be missed."
            close={() => {
              if (!save.isPending) {
                if (audition.current) player.current?.pause();
                edit(false);
              }
            }}
          >
            <fieldset className="space-y-3 text-sm" disabled={save.isPending}>
              <div className="flex flex-wrap gap-3 items-center">
                <button
                  className={BUTTON}
                  title="Set the selection start to the playhead"
                  disabled={time >= settings.end}
                  onClick={() =>
                    set({ ...settings, start: Number(time.toFixed(2)) })
                  }
                >
                  Mark in
                </button>
                <button
                  className={BUTTON}
                  title="Set the selection end to the playhead"
                  disabled={time <= settings.start}
                  onClick={() =>
                    set({
                      ...settings,
                      end: Math.min(audio.seconds, Number(time.toFixed(2))),
                    })
                  }
                >
                  Mark out
                </button>
                <button
                  className={BUTTON + " text-ember"}
                  title="Listen at the selected speed before export effects"
                  disabled={
                    settings.start < 0 ||
                    settings.start >= settings.end ||
                    settings.end > audio.seconds ||
                    settings.speed < 0.5 ||
                    settings.speed > 2
                  }
                  onClick={async () => {
                    const el = player.current;
                    if (!el) return;
                    report("");
                    try {
                      repeat(false);
                      audition.current = true;
                      el.currentTime = settings.start;
                      el.playbackRate = settings.speed;
                      await el.play();
                    } catch (e) {
                      audition.current = false;
                      el.playbackRate = 1;
                      report(String(e));
                    }
                  }}
                >
                  Preview section
                </button>
              </div>
              {previewError && <p role="alert">{previewError}</p>}
              {format === "srt" && (
                <p className="text-muted">
                  Whisper estimates timing from speech and can miss singing.
                </p>
              )}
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
                        [
                          "Start (seconds)",
                          "End (seconds)",
                          "Speed",
                          "Repeats",
                        ][i]
                      }
                      <input
                        type="number"
                        step={i === 3 ? 1 : 0.01}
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
              {(["fade", "normalize", "denoise", "trim"] as const).map(
                (k, i) => (
                  <label key={k} className="flex gap-2 items-center">
                    <input
                      type="checkbox"
                      className={CHECKBOX}
                      checked={settings[k]}
                      onChange={(e) =>
                        set({ ...settings, [k]: e.target.checked })
                      }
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
                ),
              )}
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
        </InlineSheet.Provider>
      )}
    </div>
  );
}
