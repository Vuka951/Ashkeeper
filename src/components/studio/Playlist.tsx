import { playlist, writePlaylist } from "../../lib/utils/playlist";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { StudioState } from "../../lib/queries/useStudio";
export default function Playlist({ s }: { s: StudioState }) {
  const [ids, set] = useState<number[]>(() => playlist());
  useEffect(() => {
    const sync = () => set(playlist());
    window.addEventListener("playlist-added", sync);
    return () => window.removeEventListener("playlist-added", sync);
  }, []);
  const [error, fail] = useState(false);
  const [selected, at] = useState<number>(),
    [url, play] = useState("");
  const items = ids.flatMap(
    (id) => s.history.data?.find((t) => t.id === id) ?? [],
  );
  const pos = items.findIndex((t) => t.id === selected);
  const id = items[pos]?.id;
  const data = useQuery({
    enabled: id != null,
    queryKey: ["playlist", id],
    gcTime: 0,
    queryFn: () => invoke<ArrayBuffer>("studio_audio", { id }),
  });
  useEffect(() => {
    if (!data.data || id == null) {
      play("");
      return;
    }
    const src = URL.createObjectURL(
      new Blob([data.data], { type: "audio/wav" }),
    );
    play(src);
    return () => URL.revokeObjectURL(src);
  }, [data.data, id]);
  function update(list: number[]) {
    try {
      writePlaylist(list);
      fail(false);
      if (!list.includes(selected ?? -1)) at(undefined);
      set(list);
    } catch {
      fail(true);
    }
  }
  return (
    <details
      className="text-sm"
      onToggle={(e) => {
        if (!e.currentTarget.open) at(undefined);
      }}
    >
      <summary className="cursor-pointer text-ember">
        Playlist · {items.length}
      </summary>
      <label className="my-2 block">
        Add recording
        <select
          className={LABELED_FIELD}
          value=""
          onChange={(e) => update([...ids, +e.target.value])}
        >
          <option value="" disabled>
            Choose take
          </option>
          {s.history.data
            ?.filter((t) => !ids.includes(t.id))
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.prompt}
              </option>
            ))}
        </select>
      </label>
      {items.map((t, i) => (
        <div className="flex items-center justify-between gap-3" key={t.id}>
          <button
            type="button"
            className={BUTTON + " min-w-0 min-h-control text-left"}
            aria-pressed={id === t.id}
            title={id === t.id ? "Stop playback" : "Play recording"}
            onClick={() => at(id === t.id ? undefined : t.id)}
          >
            <span aria-hidden="true" className="text-ember">
              {id === t.id ? "■" : "▶"}
            </span>
            <span className="truncate">
              {i + 1} · {t.prompt}
            </span>
          </button>
          <button
            className={BUTTON + " min-h-control"}
            aria-label={"Remove from playlist: " + t.prompt}
            onClick={() => update(ids.filter((n) => n !== t.id))}
          >
            Remove
          </button>
        </div>
      ))}
      {error && <p role="alert">Could not save your playlist.</p>}
      {data.error && (
        <p role="alert">
          Couldn’t open this recording.{" "}
          <button
            className={BUTTON + " min-h-control text-ember"}
            onClick={() => void data.refetch()}
          >
            Retry
          </button>
        </p>
      )}
      {url && id != null && (
        <audio
          key={url}
          src={url}
          autoPlay
          controls
          className="w-full"
          aria-label={"Playing " + items[pos].prompt}
          onEnded={() => at(items[pos + 1]?.id)}
        />
      )}
    </details>
  );
}
