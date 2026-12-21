import { useRecord } from "../../lib/queries/work";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { picture, uri } from "./Paint";
import type { CanvasState, Controls } from "../../lib/queries/useCanvas";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
type Saved = {
  model?: string;
  adapter?: string;
  name: string;
  controls: Controls;
  preset: string;
};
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
  const refs = useRecord<
    (Saved & {
      ref: CanvasState["reference"];
      description: string;
      seed: string;
      replacement: string;
    })[]
  >(a.scope, "references", []);
  const save = useMutation({
    mutationFn: async (items: Saved[]) => {
      localStorage.setItem("canvas.presets", JSON.stringify(items));
      update(items);
      set("");
    },
  });
  const control = useMutation({
    mutationFn: () => invoke<string | null>("import_control"),
    onSuccess: (id) => {
      if (id) a.configure({ ...a.controls, control: id });
    },
  });
  const out = useMutation({
    mutationFn: async (kind: string) => {
      if (!result) return;
      if (kind === "esrgan")
        return invoke<boolean>("upscale", { id: result.id });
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
        {a.reference && (
          <>
            <label className="block">
              Reference method
              <select
                className={LABELED_FIELD}
                value={a.controls.guide ?? ""}
                onChange={(e) =>
                  a.configure({
                    ...a.controls,
                    guide: e.target.value || undefined,
                  })
                }
              >
                <option value="">Image to image</option>
                {["scribble", "depth", "canny", "tile"].map((t) => (
                  <option key={t} value={t}>
                    ControlNet · {t}
                  </option>
                ))}
              </select>
            </label>
            {a.controls.guide && (
              <>
                <p>
                  Supply a matching guide image and compatible weights. Import
                  copies the file locally and replaces any control file with the
                  same name.
                </p>
                <button
                  className={BUTTON}
                  disabled={control.isPending}
                  onClick={() => control.mutate()}
                >
                  Import ControlNet weights
                </button>
                <p className="wrap-anywhere">
                  {a.controls.control ?? "No weights selected"}
                </p>
                {control.error && <p role="alert">{String(control.error)}</p>}
              </>
            )}
            {a.reference.mask && (
              <label className="block">
                Masked area prompt
                <input
                  className={LABELED_FIELD}
                  value={a.replacement}
                  onChange={(e) => a.replace(e.target.value)}
                />
              </label>
            )}
          </>
        )}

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
                model: a.checkpointId ?? a.model.id,
                adapter: a.extra,
                controls: a.controls,
                preset: a.preset.name,
              },
            ])
          }
        >
          Save style and controls
        </button>
        {a.reference && (
          <button
            className={BUTTON}
            disabled={
              !refs.ready ||
              !name.trim() ||
              refs.value.some((r) => r.name === name.trim())
            }
            onClick={() => {
              refs.set([
                ...refs.value,
                {
                  name: name.trim(),
                  model: a.checkpointId ?? a.model.id,
                  adapter: a.extra,
                  controls: a.controls,
                  preset: a.preset.name,
                  description: a.description,
                  seed: a.seed,
                  ref: a.reference,
                  replacement: a.replacement,
                },
              ]);
              set("");
            }}
          >
            Save reference with settings
          </button>
        )}
        {refs.error && <p role="alert">{refs.error}</p>}
        {refs.value.map((r) => (
          <div key={r.name} className="flex items-center gap-2">
            <button
              className={BUTTON + " min-w-0"}
              disabled={a.generate.isPending}
              onClick={() => {
                if (r.model) a.chooseImage(r.model);
                if (r.adapter) a.chooseCommunity(r.adapter);
                else a.clearCommunity();
                a.selectPreset(r.preset);
                a.configure(r.controls);
                a.setReference(r.ref);
                a.setDescription(r.description);
                a.setSeed(r.seed);
                a.replace(r.replacement);
              }}
            >
              <img
                className="size-10 object-contain"
                src={uri(r.ref!.reference)}
                alt=""
              />
              <span className="truncate">{r.name}</span>
            </button>
            <button
              className={BUTTON}
              onClick={() => refs.set(refs.value.filter((x) => x !== r))}
            >
              Forget
            </button>
          </div>
        ))}
        {saved.map((s) => (
          <div key={s.name} className="flex justify-between">
            <button
              disabled={a.generate.isPending}
              className={BUTTON}
              onClick={() => {
                if (s.model) a.chooseImage(s.model);
                if (s.adapter) a.chooseCommunity(s.adapter);
                else a.clearCommunity();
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
            <button className={BUTTON} onClick={() => out.mutate("esrgan")}>
              Upscale with ESRGAN file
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
