import { battlemap, printMap } from "../../lib/utils/mapPack";
import { floorNetwork } from "../../lib/utils/maps";
import { exportFile } from "../../lib/utils/export";
import { writeWork } from "../../lib/queries/work";
import Geometry from "./Geometry";
import { renderMap } from "../canvas/mapRender";
import { route, type MapRecipe } from "../../lib/utils/maps";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import type { ChatAction } from "../../lib/utils/actions";
import { Choice, N } from "../canvas/Drawing";
import { layouts, themes, mapPrompt } from "../canvas/terrain";
import Sheet from "../shared/Sheet";

export default function MapAction({
  initial,
  model,
  prompt,
  project,
  close,
  done,
}: {
  model?: string;
  prompt?: string;
  initial: Extract<ChatAction, { kind: "map" }>;
  project?: string;
  close: () => void;
  done: (map: MapRecipe) => void;
}) {
  const client = useQueryClient();
  const [theme, style] = useState(initial.theme),
    [layout, shape] = useState(initial.layout);
  const [width, size] = useState(initial.width),
    [grid, lines] = useState(initial.grid ? (initial.columns ?? 16) : 0);
  const [seed, vary] = useState(
    () => initial.seed ?? Math.floor(Math.random() * 2147483647),
  );
  const [network, setNetwork] = useState(initial.network);
  const [view, setView] = useState("Player"),
    [side, resolution] = useState(initial.side ?? 768);
  const [node, pick] = useState(
      Math.max(
        0,
        network?.nodes.findIndex(
          (n) => (n.level ?? 0) === (initial.floor ?? 0),
        ) ?? 0,
      ),
    ),
    [target, destination] = useState(
      Math.max(0, (network?.nodes.length ?? 1) - 1),
    );
  const [locked, lock] = useState(initial.lock ?? !!network);
  const [layers, adjust] = useState<Partial<MapRecipe>>({});
  const recipe: MapRecipe = {
    ...initial,
    ...layers,
    floor: network?.nodes[node]?.level ?? 0,
    network,
    theme,
    layout,
    width,
    grid: !!grid,
    columns: grid,
    seed,
    side,
    lock: locked,
  };
  const signature = JSON.stringify([recipe, view]);
  const png = useMemo(
    () =>
      renderMap(
        recipe,
        view === "Player"
          ? "player"
          : view === "GM"
            ? "gm"
            : view === "Floor mask"
              ? "mask"
              : "transparent",
      ).toDataURL(),
    [signature],
  );
  const points = network?.nodes.map((n, i) => i + " · " + n.label) ?? [];
  const path = network ? route(network, node, target) : [];
  const [saved, record] = useState("");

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
      const id = await invoke<number>("keep_map", {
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
      await writeWork("", "map-recipe-" + id, recipe);
      record(signature);
      await Promise.all(
        ["canvas-history", "history-settings"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
      return "Saved to Canvas favourites";
    },
  });
  const output = useMutation({
    mutationFn: async (kind: string) => {
      const player = {
        ...recipe,
        network: network
          ? {
              nodes: network.nodes,
              links: network.links.filter(
                ([a, b]) =>
                  !network.nodes[a].secret && !network.nodes[b].secret,
              ),
            }
          : undefined,
      };
      if (kind === "legend") {
        const points = network
          ? floorNetwork(network, recipe.floor ?? 0).nodes
          : [];
        return exportFile(
          "txt",
          [
            theme + " · GM legend · Floor " + ((recipe.floor ?? 0) + 1),
            ...points.map(
              (p, i) =>
                i +
                1 +
                ". " +
                p.label +
                " · " +
                (p.feature ?? "Plain") +
                (p.secret ? " · Secret" : "") +
                " (" +
                p.x.toFixed(1) +
                ", " +
                p.y.toFixed(1) +
                ")",
            ),
          ].join("\n"),
        );
      }
      if (kind === "vtt") {
        const size = 160,
          columns = grid || 16,
          res = Math.ceil(side / columns) * columns;
        const plain = {
          ...player,
          grid: false,
          lock: true,
          network: player.network && {
            ...player.network,
            nodes: player.network.nodes.map((n) =>
              n.secret ? { ...n, radius: undefined } : n,
            ),
          },
        };
        const mask = renderMap(plain, "mask", size)
          .getContext("2d")!
          .getImageData(0, 0, size, size);
        const image = renderMap(plain, "player", res).toDataURL().split(",")[1];
        return exportFile(
          "dd2vtt",
          JSON.stringify(battlemap(plain, image, res, mask.data, size)),
        );
      }
      const page = renderMap(recipe, view === "GM" ? "gm" : "player", side);
      return exportFile(
        "pdf",
        printMap(
          page.toDataURL("image/jpeg", 0.96).split(",")[1],
          side,
          kind === "A3",
          kind === "tiles" ? 2 : 1,
        ),
      );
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
          {initial.design && (
            <p role="status">
              The local model did not return a valid layout. Review this basic
              draft before saving.
            </p>
          )}
          <img
            className="w-full rounded-lg"
            alt={theme + " · " + layout}
            src={png}
            onClick={(e) => {
              if (!network || layout !== "Connected" || save.isPending) return;
              const r = e.currentTarget.getBoundingClientRect();
              setNetwork({
                ...network,
                nodes: network.nodes.map((n, i) =>
                  i === node
                    ? {
                        ...n,
                        x: ((e.clientX - r.left) * 100) / r.width,
                        y: ((e.clientY - r.top) * 100) / r.height,
                      }
                    : n,
                ),
              });
            }}
          />
          <p className="mt-2 text-caption text-muted">
            {side} × {side} · Seed {seed}
          </p>
          {!network && (
            <button
              className={BUTTON + " text-ember min-h-control"}
              onClick={() => {
                setNetwork({
                  nodes: [
                    { label: "Entrance", x: 10, y: 50 },
                    { label: "Chamber", x: 75, y: 50, radius: 12 },
                  ],
                  links: [[0, 1]],
                });
                shape("Connected");
                destination(1);
              }}
            >
              Start connected layout
            </button>
          )}
          {network && layout === "Connected" && (
            <div className="space-y-2 mt-3">
              <p>
                {network.nodes.filter((n) => /^T /.test(n.label)).length}{" "}
                junctions · {network.nodes.filter((n) => n.radius).length}{" "}
                {network.nodes.filter((n) => n.radius).length === 1
                  ? "room"
                  : "rooms"}
                · Click the map to move the selected point.
              </p>
              <Choice
                label="Edit point"
                options={points}
                value={points[node]}
                onChange={(v) => pick(parseInt(v))}
              />
              <Choice
                label="Route to"
                options={points}
                value={points[target]}
                onChange={(v) => destination(parseInt(v))}
              />
              <p>
                {path.map((i) => network.nodes[i].label).join(" → ") ||
                  "No route"}
              </p>
              <Geometry
                model={model}
                prompt={prompt}
                scope={project ?? ""}
                layer={(v) => adjust({ ...layers, ...v })}
                recipe={recipe}
                net={network}
                selected={node}
                target={target}
                select={pick}
                change={(next) => {
                  destination(Math.min(target, next.nodes.length - 1));
                  setNetwork(next);
                }}
              />
              {node !== target && path.length !== 2 && (
                <button
                  className={BUTTON}
                  onClick={() =>
                    setNetwork({
                      ...network,
                      links: [...network.links, [node, target]],
                    })
                  }
                >
                  Connect directly
                </button>
              )}
            </div>
          )}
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
            options={
              network
                ? ["Connected", ...layouts.slice(0, -1)]
                : layouts.slice(0, -1)
            }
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
            <button
              className={BUTTON + " min-h-control"}
              onClick={() => done(recipe)}
            >
              Done
            </button>
          </div>
          <details className="space-y-2">
            <summary className="cursor-pointer">Map layers and paths</summary>
            {(
              [
                "hideTerrain",
                "hideFloor",
                "hideWalls",
                "hideWater",
                "hideObjects",
                "hideLighting",
                "hideGameplay",
                "hideLabels",
                "curved",
              ] as const
            ).map((k, i) => (
              <button
                key={k}
                className={BUTTON + " block"}
                aria-pressed={!!recipe[k]}
                onClick={() => adjust({ ...layers, [k]: !recipe[k] })}
              >
                {
                  [
                    "Hide terrain",
                    "Hide floor",
                    "Hide walls",
                    "Hide water",
                    "Hide objects",
                    "Hide lighting",
                    "Hide gameplay",
                    "Hide GM labels",
                    "Curve paths",
                  ][i]
                }{" "}
                · {recipe[k] ? "On" : "Off"}
              </button>
            ))}
          </details>
          <details className="space-y-2">
            <summary className="cursor-pointer">Print and tabletop</summary>
            <p>
              Print {view === "GM" ? "GM" : "player"} view. Universal VTT uses
              the player layout with approximate walls. Check doors before play.
            </p>
            {["A4", "A3", "tiles", "vtt", "legend"].map((kind, i) => (
              <button
                key={kind}
                className={BUTTON + " block"}
                disabled={output.isPending}
                onClick={() => output.mutate(kind)}
              >
                {
                  [
                    "A4 PDF",
                    "A3 PDF",
                    "Four A4 tiles",
                    "Universal VTT",
                    "GM legend",
                  ][i]
                }
              </button>
            ))}
            {output.error && <p role="alert">{String(output.error)}</p>}
            {output.data && <p>Exported</p>}
          </details>
          <Choice
            label="Export layer"
            value={view}
            options={["Player", "GM", "Floor mask", "Transparent"]}
            onChange={setView}
          />
          <N
            label="Pixels per side"
            value={side}
            options={[512, 768, 1024, 1536]}
            onChange={resolution}
          />
          <Choice
            label="Lock layout"
            value={locked ? "On" : "Off"}
            options={["On", "Off"]}
            onChange={(v) => lock(v === "On")}
          />
        </fieldset>
      </div>
    </Sheet>
  );
}
