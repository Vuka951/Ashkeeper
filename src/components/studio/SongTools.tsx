import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import { stereoPart } from "../../lib/utils/songEdits";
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
  const tools = useQuery({
    queryKey: ["song_tools"],
    staleTime: 30000,
    enabled: open && !song.transient,
    retry: false,
    queryFn: () => invoke<{ extract: boolean; extend: boolean }>("song_tools"),
  });
  const [url, set] = useState("");
  const edit = useMutation({
    gcTime: 0,
    mutationFn: async (edit: Edit) => {
      const { id, tempo, language, key, seed, prompt } = song;
      const data =
        edit === "centre" || edit === "sides"
          ? stereoPart(
              source ?? (await invoke<ArrayBuffer>("studio_audio", { id })),
              edit,
            )
          : await invoke<ArrayBuffer>("edit_song", {
              options: {
                id,
                chat: chat ?? null,
                edit,
                prompt,
                lyrics: edit === "extend" ? lyrics : "",
                language,
                tempo,
                key,
                seed,
              },
            });
      if (!(data instanceof ArrayBuffer) || data.byteLength < 48)
        throw Error("No edited audio returned.");
      return {
        blob: new Blob([data], { type: "audio/wav" }),
        name: names[edit],
      };
    },
  });
  const save = useMutation({
    mutationFn: () => exportFile("wav", edit.data!.blob),
  });
  const run = (action: Edit) => {
    save.reset();
    edit.mutate(action);
  };
  useEffect(() => {
    if (!edit.data) {
      set("");
      return;
    }
    const src = URL.createObjectURL(edit.data.blob);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [edit.data]);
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
        disabled={disabled || edit.isPending || save.isPending}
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
            <button
              className={ACTION}
              title="Generate 15 seconds after the original with ACE-Step Turbo"
              onClick={() => run("extend")}
            >
              Extend by 15s
            </button>
          </>
        )}
        {tools.data?.extract && !song.transient && (
          <div className="flex items-center flex-wrap gap-3">
            Extract
            {(["vocals", "drums", "bass", "guitar"] as const).map((part) => (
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
        )}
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
        <p className="text-caption text-muted">
          Stereo splits can include several instruments.{" "}
          {song.transient
            ? "ACE edits require a saved track."
            : !tools.data?.extract &&
              "Stem extraction needs local ACE-Step Base."}{" "}
          {!song.transient &&
            !tools.data?.extend &&
            "Extension needs ACE-Step Turbo."}
        </p>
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
      {edit.data && url && (
        <div className="space-y-1">
          <p>{edit.data.name} · Preview only</p>
          <audio
            className="w-full"
            controls
            src={url}
            aria-label={edit.data.name}
          />
          <button
            className={secondary}
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            Save edited WAV
          </button>
          {save.data && <span role="status"> Saved</span>}
        </div>
      )}
      {(edit.error || save.error) && (
        <p role="alert">{String(edit.error || save.error)}</p>
      )}
    </details>
  );
}
