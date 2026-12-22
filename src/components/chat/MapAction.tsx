import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import type { ChatAction } from "../../lib/utils/actions";
import { Choice, N, surface } from "../canvas/Drawing";
import { layouts, themes, plan, terrain, mapPrompt } from "../canvas/terrain";
import Sheet from "../shared/Sheet";

export default function MapAction({
  initial,
  project,
  close,
  done,
}: {
  initial: Extract<ChatAction, { kind: "map" }>;
  project?: string;
  close: () => void;
  done: () => void;
}) {
  const client = useQueryClient();
  const [theme, style] = useState(initial.theme),
    [layout, shape] = useState(initial.layout);
  const [width, size] = useState(initial.width),
    [grid, lines] = useState(initial.grid ? 16 : 0);
  const [seed, vary] = useState(() => Math.floor(Math.random() * 2147483647));
  const png = useMemo(
    () =>
      terrain(
        plan(768, 768, layout, width, 50, 50, surface(1, 1)),
        theme,
        seed,
        grid,
      ).toDataURL(),
    [layout, width, theme, seed, grid],
  );
  const [saved, record] = useState("");
  const signature = [theme, layout, width, grid, seed].join(":");
  const save = useMutation({
    mutationFn: async (keep: boolean) => {
      const data = png.split(",")[1];
      if (!keep)
        return (await invoke<boolean>("export_media", { kind: "png", data }))
          ? "PNG exported"
          : "";
      const description =
        theme +
        " map · " +
        layout +
        " · " +
        width +
        "% wide" +
        (grid ? " · " + grid + " columns" : "");
      await invoke("keep_map", {
        data,
        request: {
          project,
          description,
          model_name: "Map renderer",
          variant: "dreamshaper",
          preset: "No preset",
          seed,
          prompt: mapPrompt(theme, layout).replace(
            "gridless",
            grid ? grid + " column grid" : "gridless",
          ),
        },
      });
      record(signature);
      await Promise.all(
        ["canvas-history", "history-settings"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      return "Saved to Canvas favourites";
    },
  });
  const kept = saved === signature;
  return (
    <Sheet
      wide
      title="Top-down map"
      description="Rendered locally from the layout below. Adjust the paths or try different textures before saving."
      close={() => {
        if (!save.isPending) close();
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_12rem] gap-4 text-sm">
        <div>
          <img
            className="w-full rounded-lg"
            alt={theme + " · " + layout}
            src={png}
          />
          <p className="mt-2 text-caption text-muted">
            768 × 768 · Seed {seed}
          </p>
          {save.error && <p role="alert">{String(save.error)}</p>}
          {save.data && <p role="status">{save.data}</p>}
        </div>
        <fieldset
          className="min-w-0 space-y-3"
          disabled={save.isPending}
          onChange={() => save.reset()}
        >
          <Choice
            label="Map theme"
            value={theme}
            options={themes}
            onChange={style}
          />
          <Choice
            label="Passage layout"
            value={layout}
            options={layouts.slice(0, -1)}
            onChange={shape}
          />
          <N
            label="Path width %"
            value={width}
            options={[12, 18, 26]}
            onChange={size}
          />
          <N
            label="Grid columns (0 hides)"
            value={grid}
            options={[0, 8, 12, 16, 24, 32]}
            onChange={lines}
          />
          <button
            className={BUTTON + " text-ember min-h-control"}
            onClick={() => {
              save.reset();
              vary(seed + 1);
            }}
          >
            Vary textures
          </button>
          <button
            className={ACTION + " w-full"}
            disabled={kept}
            onClick={() => save.mutate(true)}
          >
            Keep in favourites
          </button>
          <div className="flex justify-between">
            <button
              className={BUTTON + " min-h-control"}
              onClick={() => save.mutate(false)}
            >
              Export PNG
            </button>
            <button className={BUTTON + " min-h-control"} onClick={done}>
              Done
            </button>
          </div>
        </fieldset>
      </div>
    </Sheet>
  );
}
