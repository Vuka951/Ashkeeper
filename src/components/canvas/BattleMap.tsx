import { useMutation } from "@tanstack/react-query";
import { readWork, writeWork } from "../../lib/queries/work";
import { useState } from "react";
import { Choice, N } from "./Drawing";
import { layouts, themes, terrain, plan, mapPrompt } from "./terrain";
import { BUTTON, ACTION } from "../../lib/constants/styles";
export default function BattleMap({
  scope,
  source,
  add,
  paint,
  describe,
}: {
  scope: string;
  source: () => HTMLCanvasElement;
  add: (surface: HTMLCanvasElement, name: string) => void;
  paint: () => void;
  describe: (prompt: string) => void;
}) {
  const [theme, style] = useState(themes[0]),
    [layout, shape] = useState(layouts[0]),
    [width, size] = useState(18),
    [x, horizontal] = useState(50),
    [y, vertical] = useState(50),
    [grid, lines] = useState(0),
    [seed, vary] = useState(11);
  const send = useMutation({
    mutationFn: async () => {
      if (!scope) throw Error("Select a project first.");
      const art = source().toDataURL("image/jpeg", 0.96);
      const world = (await readWork<{ value: unknown[] }>(scope, "world")) ?? {
        value: [],
      };
      const item = {
        id: crypto.randomUUID(),
        type: "Map",
        name: theme + " · " + layout,
        description: "",
        detail: "",
        art,
        cues: [],
        links: [],
        pins: [],
      };
      await writeWork(scope, "world", {
        ...world,
        value: [item, ...world.value],
      });
      return item.name;
    },
  });
  function build(texture: boolean) {
    send.reset();
    const base = source(),
      mask = plan(base.width, base.height, layout, width, x, y, base);
    if (texture) {
      add(terrain(mask, theme, seed, grid), theme);
      vary(seed + 1);
    } else {
      add(mask, "Walkable floor");
      paint();
      shape("Painted floor");
    }
  }
  return (
    <details className="space-y-3">
      <summary className="cursor-pointer text-ember">Top-down map</summary>
      <p className="text-sm">
        Choose a layout and create a finished map locally. For custom paths
        paint white passages on black, leaving the junctions open. Painted floor
        uses the light areas of your drawing.
      </p>
      <Choice
        label="Map layout"
        value={layout}
        options={layouts}
        onChange={shape}
      />
      <Choice
        label="Map terrain"
        value={theme}
        options={themes}
        onChange={style}
      />
      {layout !== "Painted floor" && (
        <>
          <N
            label="Passage width %"
            value={width}
            options={[8, 12, 16, 18, 20, 24, 30, 40]}
            onChange={size}
          />
          <N
            label="Junction across %"
            value={x}
            options={[20, 30, 40, 50, 60, 70, 80]}
            onChange={horizontal}
          />
          <N
            label="Junction down %"
            value={y}
            options={[20, 30, 40, 50, 60, 70, 80]}
            onChange={vertical}
          />
        </>
      )}
      <N
        label="Grid columns (0 hides)"
        value={grid}
        options={[0, 8, 12, 16, 20, 24, 32]}
        onChange={lines}
      />
      <button type="button" className={ACTION} onClick={() => build(true)}>
        Create map layer
      </button>
      {scope ? (
        <button
          className={BUTTON}
          disabled={send.isPending}
          onClick={() => send.mutate()}
        >
          Copy visible map to Scene Builder
        </button>
      ) : (
        <p>Open Canvas from a project to copy the map to Scene Builder.</p>
      )}
      {send.data && <p role="status">Saved {send.data} in this project.</p>}
      {send.error && <p role="alert">{String(send.error)}</p>}
      <button type="button" className={BUTTON} onClick={() => build(false)}>
        Edit floor layout
      </button>
      <button
        type="button"
        className={BUTTON}
        onClick={() => describe(mapPrompt(theme, layout))}
      >
        Set map prompt
      </button>
      <p className="text-sm">
        Use Sketchbook and export → PNG to preserve the layout exactly. For AI
        variations, set the prompt, use reference and generate. Higher redraw
        strength can move walls.
      </p>
    </details>
  );
}
