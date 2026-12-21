import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { picture, uri } from "./Paint";
import type { CanvasState, Controls } from "../../lib/queries/useCanvas";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
type Saved = { name: string; controls: Controls; preset: string };
export default function Extras({ canvas: a }: { canvas: CanvasState }) {
  const [saved, update] = useState<Saved[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("canvas.presets") ?? "[]");
    } catch {
      return [];
    }
  });
  const [name, set] = useState(""),
    [split, move] = useState(50);
  const result = a.result;
  const save = useMutation({
    mutationFn: async (items: Saved[]) => {
      localStorage.setItem("canvas.presets", JSON.stringify(items));
      update(items);
      set("");
    },
  });
  const out = useMutation({
    mutationFn: async (kind: string) => {
      if (!result) return;
      if (kind === "json") {
        const { png: _, thumbnail: __, ...scene } = result;
        return exportFile("json", JSON.stringify(scene, null, 2));
      }
      const sheet = document.createElement("canvas"),
        ctx = sheet.getContext("2d")!;
      if (kind === "sheet") {
        const cells = a.batch;
        sheet.width = 1024;
        sheet.height = 512 * Math.ceil(cells.length / 2);
        ctx.fillStyle = "#201e24";
        ctx.fillRect(0, 0, sheet.width, sheet.height);
        for (const [i, item] of cells.entries()) {
          const img = await picture(
            uri(
              item.thumbnail
                ? await invoke<string>("canvas_image", { id: item.id })
                : item.png,
            ),
          );
          const scale = Math.min(490 / img.width, 450 / img.height);
          ctx.drawImage(
            img,
            (i % 2) * 512 + 256 - (img.width * scale) / 2,
            Math.floor(i / 2) * 512 + 235 - (img.height * scale) / 2,
            img.width * scale,
            img.height * scale,
          );
          ctx.fillStyle = "#fff";
          ctx.font = "18px sans-serif";
          ctx.fillText(
            "Seed " + item.seed,
            (i % 2) * 512 + 20,
            Math.floor(i / 2) * 512 + 490,
          );
        }
      } else {
        const img = await picture(uri(result.png));
        sheet.width = img.width * 2;
        sheet.height = img.height * 2;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, sheet.width, sheet.height);
      }
      return invoke<boolean>("export_media", {
        kind: "png",
        data: sheet.toDataURL().split(",")[1],
      });
    },
  });
  const original =
    a.reference?.reference ?? a.batch.find((b) => b.id !== result?.id)?.png;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted">
        Custom presets and exports
      </summary>
      <div className="mt-2 space-y-3">
        <label className="block">
          Save style as
          <input
            className={LABELED_FIELD}
            maxLength={60}
            value={name}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button
          className={BUTTON}
          disabled={!name.trim() || saved.some((s) => s.name === name.trim())}
          onClick={() =>
            save.mutate([
              ...saved,
              {
                name: name.trim(),
                controls: a.controls,
                preset: a.preset.name,
              },
            ])
          }
        >
          Save style and controls
        </button>
        {saved.map((s) => (
          <div key={s.name} className="flex justify-between">
            <button
              disabled={a.generate.isPending}
              className={BUTTON}
              onClick={() => {
                a.configure(s.controls);
                a.selectPreset(s.preset);
              }}
            >
              {s.name}
            </button>
            <button
              className={BUTTON}
              onClick={() => save.mutate(saved.filter((t) => t !== s))}
            >
              Remove
            </button>
          </div>
        ))}
        {result && (
          <fieldset
            disabled={out.isPending || a.generate.isPending}
            className="flex flex-wrap gap-3"
          >
            <button className={BUTTON} onClick={() => out.mutate("json")}>
              Export prompt and settings
            </button>
            <button className={BUTTON} onClick={() => out.mutate("2x")}>
              Save 2× PNG
            </button>
            {a.batch.length > 1 && (
              <button className={BUTTON} onClick={() => out.mutate("sheet")}>
                Save contact sheet
              </button>
            )}
          </fieldset>
        )}
        {out.data && <p>Export saved.</p>}
        {(out.error || save.error) && (
          <p role="alert">{String(out.error || save.error)}</p>
        )}
        {original && result && (
          <>
            <div className="relative aspect-square">
              <img
                src={uri(original)}
                alt="Before"
                className="size-full object-contain"
              />
              <img
                src={uri(result.png)}
                alt="After"
                className="absolute inset-0 size-full object-contain"
                style={{ clipPath: "inset(0 0 0 " + split + "%)" }}
              />
            </div>
            <label>
              Compare before and after
              <input
                type="range"
                className={LABELED_FIELD}
                value={split}
                onChange={(e) => move(Number(e.target.value))}
              />
            </label>
          </>
        )}
      </div>
    </details>
  );
}
