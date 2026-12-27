import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import {
  backingTrack,
  remixVocals,
  stereoPart,
} from "../../lib/utils/songEdits";
import type { MediaResult } from "../../lib/types/chat";
import { stop } from "../../lib/queries/desktop";

type Edit =
  "extend" | "vocals" | "drums" | "bass" | "guitar" | "centre" | "sides";
const names: Record<Edit, string> = {
  extend: "Extended song",
  vocals: "Vocals",
  drums: "Drums",
  bass: "Bass",
  guitar: "Guitar",
  centre: "Stereo centre",
  sides: "Stereo sides",
};
type Song = Pick<
  MediaResult,
  "id" | "prompt" | "tempo" | "language" | "key" | "seed" | "transient"
>;
const secondary = BUTTON + " min-h-control text-ember";
const wav = (buffer: ArrayBuffer) => new Blob([buffer], { type: "audio/wav" });
function Preview({
  take,
}: {
  take: { name: string; blob: Blob; start?: number };
}) {
  const [url, set] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(take.blob);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [take.blob]);
  return (
    <div className="space-y-1">
      <p>{take.name} · Preview only</p>
      {url && (
        <audio
          className="w-full"
          controls
          src={url}
          aria-label={take.name}
          onLoadedMetadata={(e) => {
            if (take.start) e.currentTarget.currentTime = take.start;
          }}
        />
      )}
    </div>
  );
}
export default function SongTools({
  song,
  chat,
  source,
  disabled,
}: {
  song: Song;
  chat?: string;
  source?: ArrayBuffer;
  disabled?: boolean;
}) {
  const [open, toggle] = useState(false);
  const [lyrics, write] = useState("");
  const [extra, length] = useState(15);
  const tools = useQuery({
    queryKey: ["song_tools"],
    enabled: open && !song.transient,
    staleTime: 30000,
    retry: false,
    queryFn: () => invoke<{ extract: boolean; extend: boolean }>("song_tools"),
  });
  const edit = useMutation({
    gcTime: 0,
    mutationFn: async (edit: Edit) => {
      const { id, tempo, language, key, seed, prompt } = song;
      const original = () =>
        source ?? invoke<ArrayBuffer>("studio_audio", { id });
      const data =
        edit === "centre" || edit === "sides"
          ? stereoPart(await original(), edit)
          : await invoke<ArrayBuffer>("edit_song", {
              options: {
                id,
                chat: chat ?? null,
                edit,
                prompt,
                extra: edit === "extend" ? extra : undefined,
                lyrics: edit === "extend" ? lyrics : "",
                language,
                tempo,
                key,
                seed,
              },
            });
      if (!(data instanceof ArrayBuffer) || data.byteLength < 48)
        throw Error("No edited audio returned.");
      const start =
        edit === "extend"
          ? Math.max(0, (data.byteLength - 44) / 176400 - extra - 2)
          : undefined;
      const backing =
        edit === "vocals"
          ? wav(backingTrack(await original(), data))
          : undefined;
      return { blob: wav(data), name: names[edit], start, backing };
    },
  });
  const [backing, listen] = useState(false);
  const result = edit.data;
  const remix = useMutation({
    gcTime: 0,
    mutationFn: async (name: "Vocals forward" | "Softer vocals") => ({
      name,
      blob: await remixVocals(result!.backing!, result!.blob, name),
    }),
  });
  const take =
    remix.data ??
    (backing && result?.backing
      ? { blob: result.backing, name: "Backing estimate" }
      : result);
  const save = useMutation({
    mutationFn: async (pair: boolean) => {
      if (!pair) return exportFile("wav", take!.blob);
      const { zipSync } = await import("fflate");
      const archive = zipSync(
        {
          "vocals.wav": new Uint8Array(await result!.blob.arrayBuffer()),
          "backing.wav": new Uint8Array(await result!.backing!.arrayBuffer()),
        },
        { level: 0 },
      );
      return exportFile("zip", new Blob([archive.buffer as ArrayBuffer]));
    },
  });
  const run = (action: Edit) => {
    save.reset();
    remix.reset();
    listen(false);
    edit.mutate(action);
  };
  return (
    <details
      onToggle={(e) => toggle(e.currentTarget.open)}
      className="text-sm space-y-2"
    >
      <summary
        className="cursor-pointer text-ember"
        title="Extend a track or isolate parts of its mix"
      >
        Song tools
      </summary>
      <fieldset
        className="space-y-2"
        disabled={
          disabled || edit.isPending || save.isPending || remix.isPending
        }
      >
        {tools.data?.extend && !song.transient && (
          <>
            <label className="block">
              Next lyrics
              <textarea
                maxLength={2000}
                className={LABELED_FIELD}
                placeholder="Leave blank for an instrumental ending"
                value={lyrics}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <div
              role="group"
              aria-label="Extension length"
              className="flex items-center flex-wrap gap-2"
            >
              {[5, 15, 30, 60].map((sec) => (
                <button
                  key={sec}
                  className={
                    BUTTON +
                    " min-h-control aria-pressed:bg-hover aria-pressed:text-ember px-2"
                  }
                  aria-pressed={extra === sec}
                  title={"Add " + sec + " seconds to this recording"}
                  onClick={() => length(sec)}
                >
                  +{sec}s
                </button>
              ))}
              <button
                className={ACTION}
                title="Preview starts just before the new section"
                onClick={() => run("extend")}
              >
                Extend by {extra}s
              </button>
            </div>
          </>
        )}
        {!song.transient && tools.data && (
          <>
            <div className="flex items-center flex-wrap gap-3">
              <button
                className={secondary}
                title={
                  tools.data.extract
                    ? "Estimate the vocal stem with ACE-Step Base"
                    : "Focus on centred vocal frequencies in the original stereo recording"
                }
                onClick={() => run("vocals")}
              >
                Vocals + backing
              </button>
              {tools.data.extract &&
                (["drums", "bass", "guitar"] as const).map((part) => (
                  <button
                    key={part}
                    className={secondary}
                    title="Estimate this stem from the recording with ACE-Step Base"
                    onClick={() => run(part)}
                  >
                    {names[part]}
                  </button>
                ))}
            </div>
            <p className="text-caption text-muted">
              {tools.data.extract ? "ACE-Step Base" : "Stereo vocal filter"} ·
              Estimates may include other instruments.
            </p>
          </>
        )}
        <details>
          <summary
            className="cursor-pointer text-muted"
            title="Split audio by its stereo position"
          >
            Stereo channels
          </summary>
          <div className="flex flex-wrap gap-3">
            <button
              className={secondary}
              title="Keep sound shared by left and right channels"
              onClick={() => run("centre")}
            >
              Stereo centre
            </button>
            <button
              className={secondary}
              title="Remove sound shared by both channels, including centred vocals"
              onClick={() => run("sides")}
            >
              Stereo sides
            </button>
          </div>
        </details>
        {(song.transient || (tools.data && !tools.data.extend)) && (
          <p className="text-caption text-muted">
            {song.transient
              ? "Song edits require a saved track."
              : "Extension needs ACE-Step Turbo."}
          </p>
        )}
      </fieldset>
      {tools.error && <p role="alert">{String(tools.error)}</p>}
      {edit.isPending && (
        <div role="status">
          Editing locally…{" "}
          {edit.variables !== "centre" && edit.variables !== "sides" && (
            <button className={secondary} onClick={() => void stop()}>
              Stop
            </button>
          )}
        </div>
      )}
      {take && (
        <div className="space-y-1">
          {result?.backing && (
            <div
              role="group"
              aria-label="Listen to estimate"
              className="flex items-center flex-wrap gap-2"
            >
              {["Vocals", "Backing"].map((item, i) => (
                <button
                  key={item}
                  disabled={save.isPending || remix.isPending}
                  className={BUTTON + " min-h-control aria-pressed:text-ember"}
                  aria-pressed={!remix.data && backing === !!i}
                  onClick={() => {
                    remix.reset();
                    listen(!!i);
                    save.reset();
                  }}
                >
                  {item}
                </button>
              ))}
              {(["Vocals forward", "Softer vocals"] as const).map((name) => (
                <button
                  key={name}
                  className={BUTTON + " min-h-control aria-pressed:text-ember"}
                  disabled={save.isPending || remix.isPending}
                  aria-pressed={remix.data?.name === name}
                  title="Rebalance the two estimates by 6 dB without another generation"
                  onClick={() => {
                    save.reset();
                    remix.mutate(name);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {remix.isPending && <p role="status">Mixing locally…</p>}
          <Preview key={take.name} take={take} />
          <div className="flex gap-3 flex-wrap items-center">
            <button
              className={secondary}
              disabled={save.isPending || remix.isPending}
              onClick={() => save.mutate(false)}
            >
              Save edited WAV
            </button>
            {result?.backing && (
              <button
                className={secondary}
                title="Export the vocal and backing estimates as separate WAV files"
                disabled={save.isPending || remix.isPending}
                onClick={() => save.mutate(true)}
              >
                Save both ZIP
              </button>
            )}
            {save.data && <span role="status"> Saved</span>}
          </div>
        </div>
      )}
      {(edit.error || remix.error || save.error) && (
        <p role="alert">{String(edit.error || remix.error || save.error)}</p>
      )}
    </details>
  );
}
