import { useSession } from "../../lib/queries/work";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { mix, type Edit } from "../../lib/utils/mix";
import { exportFile } from "../../lib/utils/export";
import { BUTTON, LABELED_FIELD, CHECKBOX } from "../../lib/constants/styles";
import type { StudioState, Clip } from "../../lib/queries/useStudio";
export default function Mixer({
  studio: s,
  clip,
}: {
  studio: StudioState;
  clip: Clip;
}) {
  const [edit, set] = useState<Edit>({
    start: 0,
    end: clip.seconds,
    fadeIn: 0,
    fadeOut: 0,
    level: 50,
    normalise: false,
    loop: false,
  });
  const [layer, choose] = useState(""),
    [url, play] = useState("");
  const session = useSession(
    s.scope,
    "mix:" + clip.id,
    true,
    { edit, layer },
    (d) => {
      if (d) {
        set(d.edit);
        choose(d.layer);
      }
    },
  );
  const start = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const output = useMutation({
    mutationFn: async (kind: "wav" | "aiff" | "preview") => {
      const audio = (id: number) => invoke<ArrayBuffer>("studio_audio", { id });
      const result = mix(
        await audio(clip.id),
        edit,
        layer ? await audio(+layer) : undefined,
        kind === "aiff",
      );
      if (kind === "preview") {
        play(URL.createObjectURL(result));
        return false;
      }
      return exportFile(kind, result);
    },
  });
  return (
    <details className="my-3 text-sm">
      <summary className="cursor-pointer text-ember">
        Trim, layer and export
      </summary>
      {session.error && <p role="alert">{session.error}</p>}
      <fieldset
        disabled={output.isPending}
        className="mt-3 grid grid-cols-2 gap-3"
      >
        <div
          className="col-span-2 flex h-16 touch-none cursor-crosshair items-center bg-sidebar"
          title="Drag to select a range"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            start.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (start.current == null) return;
            const r = e.currentTarget.getBoundingClientRect();
            const times = [start.current, e.clientX]
              .map((x) =>
                Math.max(
                  0,
                  Math.min(
                    clip.seconds,
                    Math.round(((x - r.x) / r.width) * clip.seconds * 100) /
                      100,
                  ),
                ),
              )
              .sort((a, b) => a - b);
            if (times[1] > times[0])
              set({ ...edit, start: times[0], end: times[1] });
            start.current = null;
          }}
        >
          {clip.peaks.map((v, i) => (
            <span
              key={i}
              style={{ height: Math.max(2, v * 100) + "%" }}
              className={
                "flex-1 " +
                ((i / clip.peaks.length) * clip.seconds >= edit.start &&
                (i / clip.peaks.length) * clip.seconds <= edit.end
                  ? "bg-ember"
                  : "bg-muted")
              }
            />
          ))}
        </div>
        {(["start", "end", "fadeIn", "fadeOut", "level"] as const).map(
          (key, i) => (
            <label key={key}>
              {
                [
                  "Start (s)",
                  "End (s)",
                  "Fade in (s)",
                  "Fade out (s)",
                  "Layer volume (%)",
                ][i]
              }
              <input
                className={LABELED_FIELD}
                type="number"
                step={0.01}
                min={0}
                max={key === "level" ? 100 : clip.seconds}
                value={edit[key]}
                onChange={(e) =>
                  set({
                    ...edit,
                    [key]: Math.max(
                      0,
                      Math.min(
                        key === "level" ? 100 : clip.seconds,
                        Number(e.target.value),
                      ),
                    ),
                  })
                }
              />
            </label>
          ),
        )}
        <label>
          Layer
          <select
            className={LABELED_FIELD}
            value={layer}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">None</option>
            {s.history.data
              ?.filter((t) => t.id !== clip.id)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.prompt}
                </option>
              ))}
          </select>
        </label>
        <label>
          <input
            className={CHECKBOX}
            type="checkbox"
            checked={edit.normalise}
            onChange={(e) => set({ ...edit, normalise: e.target.checked })}
          />{" "}
          Normalise
        </label>
        <label>
          <input
            className={CHECKBOX}
            type="checkbox"
            checked={edit.loop}
            onChange={(e) => set({ ...edit, loop: e.target.checked })}
          />{" "}
          Crossfade loop
        </label>
        {layer && (
          <label className="col-span-2 flex items-center gap-2">
            <input
              className={CHECKBOX}
              type="checkbox"
              checked={!!edit.duck}
              onChange={(e) => set({ ...edit, duck: e.target.checked })}
            />
            Lower the original while the layer plays
          </label>
        )}
        <div className="col-span-2 flex flex-wrap gap-3">
          {(["preview", "wav", "aiff"] as const).map((kind) => (
            <button
              key={kind}
              className={BUTTON}
              onClick={() => output.mutate(kind)}
            >
              {kind === "preview"
                ? "Preview mix"
                : "Export " + kind.toUpperCase()}
            </button>
          ))}
        </div>
        {url && (
          <audio
            controls
            loop={edit.loop}
            src={url}
            className="col-span-2 w-full"
          />
        )}
        {output.error && (
          <p role="alert" className="col-span-2">
            {String(output.error)}
          </p>
        )}
        {output.data && <p>Export saved.</p>}
      </fieldset>
    </details>
  );
}
