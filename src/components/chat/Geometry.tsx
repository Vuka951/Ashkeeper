import { reconnect, validMarks } from "../../lib/utils/mapMarks";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import {
  addPoint,
  spaceRooms,
  features,
  checkNetwork,
  validNetwork,
  type Network,
  type MapRecipe,
  type Node,
  type Feature,
} from "../../lib/utils/maps";
import { Choice, N } from "../canvas/Drawing";
import { LABELED_FIELD, ROW } from "../../lib/constants/styles";
import { write } from "../../lib/queries/creative";
import { exportFile } from "../../lib/utils/export";
import { useRecord } from "../../lib/queries/work";
export default function Geometry({
  model,
  prompt,
  net,
  change,
  selected,
  target,
  select,
  recipe,
  scope,
  layer,
}: {
  model?: string;
  prompt?: string;
  net: Network;
  change: (n: Network) => void;
  selected: number;
  target: number;
  select: (i: number) => void;
  recipe: MapRecipe;
  scope: string;
  layer: (n: Partial<MapRecipe>) => void;
}) {
  const n = net.nodes[selected],
    [kind, set] = useState("Round room");
  const saved = useRecord<{ title: string; network: Network }[]>(
    scope,
    "layouts",
    [],
  );
  function update(p: Partial<Node>) {
    change({
      ...net,
      nodes: net.nodes.map((item, i) =>
        i === selected ? { ...item, ...p } : item,
      ),
    });
  }
  const linked = net.links.some(
    (l) => l.includes(selected) && l.includes(target),
  );
  const loadFile = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 500000)
        throw Error("Choose an Ashkeeper layout under 500 KB.");
      const recipe = JSON.parse(await file.text());
      if (
        !validNetwork(recipe?.network) ||
        (recipe.marks !== undefined && !validMarks(recipe.marks))
      )
        throw Error(
          "Choose an exported connected map with valid points and links.",
        );
      select(0);
      change(recipe.network);
      layer({ marks: recipe.marks });
    },
  });
  const design = useMutation({
    mutationFn: async (cmd: string) => {
      if (cmd === "export")
        return exportFile("json", JSON.stringify(recipe, null, 2));
      if (cmd === "save") {
        saved.set(
          [
            {
              title: n.label + " · " + new Date().toLocaleString(),
              network: net,
            },
            ...saved.value,
          ].slice(0, 40),
        );
        return;
      }
      const raw = await write(
        model,
        'Design a connected top-down map. Only return JSON {"nodes":[{"label":"Entrance","x":10,"y":50},{"label":"Cavern","x":65,"y":50,"radius":12}],"links":[[0,1]]}. Use zero-based indices. Coordinates are numbers between 0 and 100. North is smaller y. Add nodes for bends and junctions. Only rooms use radius. Secret nodes have secret:true. Use level:0 for ground, level:1 for next floor, feature:"Stairs" on both ends of a link between floors. No markdown.',
        prompt!,
      );
      const parsed = JSON.parse(
        raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1),
      );
      if (!validNetwork(parsed))
        throw Error(
          "The generated layout was invalid. Your existing layout is unchanged.",
        );
      select(0);
      change(parsed);
    },
  });
  return (
    <details>
      <summary className="cursor-pointer text-ember">
        Rooms, floors and checks
      </summary>
      <div className="space-y-2 mt-2">
        <label className="block">
          Import connected layout
          <input
            className={LABELED_FIELD}
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) loadFile.mutate(f);
              e.target.value = "";
            }}
          />
        </label>
        {loadFile.error && <p role="alert">{String(loadFile.error)}</p>}
        {model && prompt && (
          <button
            className={ROW}
            disabled={design.isPending}
            onClick={() => design.mutate("design")}
          >
            {design.isPending
              ? "Working…"
              : "Redesign from request using local model"}
          </button>
        )}
        <label className="block">
          Point name
          <input
            className={LABELED_FIELD}
            maxLength={70}
            value={n.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </label>
        <Choice
          label="Map feature"
          options={[...features]}
          value={n.feature ?? "Plain"}
          onChange={(v) => update({ feature: v as Feature })}
        />
        <N
          label="Room radius"
          value={n.radius ?? 0}
          options={[...new Set([0, 4, 6, 8, 10, 12, 16, 20, n.radius ?? 0])]}
          onChange={(radius) => update({ radius: radius || undefined })}
        />
        <Choice
          label="Add from selected point"
          value={kind}
          options={[
            "Round room",
            "Square room",
            "Secret room",
            "Junction",
            "Stairs",
          ]}
          onChange={set}
        />
        <button
          className={ROW}
          disabled={
            net.nodes.length >= 64 ||
            (kind === "Stairs" && (n.level ?? 0) >= 11)
          }
          onClick={() => {
            change(addPoint(net, selected, kind));
            select(net.nodes.length);
          }}
        >
          Add connected point
        </button>
        <button className={ROW} onClick={() => update({ secret: !n.secret })}>
          {n.secret ? "Reveal point" : "Hide from players"}
        </button>
        {linked && selected !== target && (
          <button
            className={ROW}
            onClick={() =>
              change({
                ...net,
                links: net.links.filter(
                  (l) => !(l.includes(selected) && l.includes(target)),
                ),
              })
            }
          >
            Disconnect selected points
          </button>
        )}
        {selected !== 0 && (
          <button
            className={ROW}
            onClick={() => {
              select(0);
              change({
                nodes: net.nodes.filter((_, i) => i !== selected),
                links: net.links
                  .filter((l) => !l.includes(selected))
                  .map(([a, b]) => [
                    a > selected ? a - 1 : a,
                    b > selected ? b - 1 : b,
                  ]),
              });
            }}
          >
            Remove point
          </button>
        )}
        {(["lake", "mushrooms", "hideObjects", "hideLabels"] as const).map(
          (k, i) => (
            <button
              key={k}
              className={ROW}
              aria-pressed={!!recipe[k]}
              onClick={() => layer({ [k]: !recipe[k] })}
            >
              {
                [
                  "Lake",
                  "Glowing mushrooms",
                  "Hide features",
                  "Hide GM labels",
                ][i]
              }{" "}
              · {recipe[k] ? "On" : "Off"}
            </button>
          ),
        )}
        <p>Floor {(n.level ?? 0) + 1} · Choose a point to view its floor.</p>
        <p>
          {checkNetwork(net).join(" ") ||
            "All points connected. No room overlaps detected."}
        </p>
        <button
          className={ROW}
          title="Join detached areas using nearby points and add stairs between floors"
          onClick={() => change(reconnect(net))}
        >
          Repair disconnected routes
        </button>
        <button className={ROW} onClick={() => change(spaceRooms(net))}>
          Separate overlapping rooms
        </button>
        <button className={ROW} onClick={() => design.mutate("export")}>
          Export editable map JSON
        </button>
        <button
          className={ROW}
          disabled={!saved.ready}
          onClick={() => design.mutate("save")}
        >
          Save layout in workspace
        </button>
        {saved.value.map(({ title, network }, i) => (
          <button
            key={i}
            className={ROW}
            onClick={() => {
              if (validNetwork(network)) {
                select(0);
                change(network);
              }
            }}
          >
            Load {title}
          </button>
        ))}
        {(saved.error || design.error) && (
          <p role="alert">{saved.error || String(design.error)}</p>
        )}
      </div>
    </details>
  );
}
