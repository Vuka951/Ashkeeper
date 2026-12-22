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
  const [pos, at] = useState(-1),
    [url, play] = useState("");
  const items = ids.flatMap(
    (id) => s.history.data?.find((t) => t.id === id) ?? [],
  );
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
      at(-1);
      set(list);
    } catch {
      fail(true);
    }
  }
  return (
    <details className="text-sm">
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
          <button className={BUTTON + " min-w-0"} onClick={() => at(i)}>
            <span className="truncate">
              {i + 1} · {t.prompt}
            </span>
          </button>
          <button
            className={BUTTON}
            onClick={() => update(ids.filter((n) => n !== t.id))}
          >
            Remove
          </button>
        </div>
      ))}
      {error && <p role="alert">Could not save your playlist.</p>}
      {data.error && <p role="alert">{String(data.error)}</p>}
      {url && (
        <audio
          key={url}
          src={url}
          autoPlay
          controls
          className="w-full"
          onEnded={() => at(pos + 1 < items.length ? pos + 1 : -1)}
        />
      )}
    </details>
  );
}
