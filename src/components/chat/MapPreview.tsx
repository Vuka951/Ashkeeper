import ArtView from "./ArtView";
import { useMemo } from "react";
import RoomHandles from "./RoomHandles";
import { useMutation } from "@tanstack/react-query";
import { addFloor } from "../../lib/utils/buildings";
import { exportFloors } from "../canvas/floorPack";
import { useEffect, useRef, useState, memo } from "react";
import {
  Brush,
  Droplets,
  Sprout,
  Milestone,
  Sun,
  MountainSnow,
  Move,
  Layers,
  Download,
  Mountain,
  Route,
  BrickWall,
  Waves,
  Trees,
  DoorOpen,
  Flame,
  Table2,
  Bed,
  Undo2,
  SlidersHorizontal,
  Check,
  X,
} from "lucide-react";
import { renderMap } from "../canvas/mapRender";
import type { MapRecipe } from "../../lib/utils/maps";
import {
  tools,
  minPoints,
  type Point,
  type Mark,
} from "../../lib/utils/mapMarks";
import { BUTTON, ACTION, ICON } from "../../lib/constants/styles";
import { InlineSheet } from "../shared/Sheet";
import { lazy, Suspense } from "react";
const MapAction = lazy(() => import("./MapAction"));

type Props = {
  recipe: MapRecipe;
  save: (m: MapRecipe) => void;
  project?: string;
};
export function MapPreview({ recipe, save, project }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, show] = useState(false),
    [edit, open] = useState(""),
    [large, expand] = useState(false),
    [floor, view] = useState(recipe.floor ?? 0);
  const floors = useMemo(
    () =>
      [...new Set(recipe.network?.nodes.map((n) => n.level ?? 0) ?? [])].sort(
        (a, b) => a - b,
      ),
    [recipe.network],
  );
  const current = useMemo(
    () => (floor === (recipe.floor ?? 0) ? recipe : { ...recipe, floor }),
    [recipe, floor],
  );
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => show(entry.isIntersecting),
      { rootMargin: "200px" },
    );
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  const close = () => open("");
  const pack = useMutation({ mutationFn: () => exportFloors(recipe) });
  return (
    <div
      ref={ref}
      data-creation-editing={!!edit || undefined}
      data-creation-large={large || !!edit || undefined}
      className="w-full"
    >
      {edit === "advanced" ? (
        <InlineSheet.Provider value={true}>
          <Suspense fallback={<p role="status">Opening map…</p>}>
            <MapAction
              initial={current}
              project={project}
              close={close}
              done={(m) => {
                if (JSON.stringify(current) !== JSON.stringify(m)) save(m);
                close();
              }}
            />
          </Suspense>
        </InlineSheet.Provider>
      ) : edit === "floor" ? (
        <NewFloor
          recipe={recipe}
          close={close}
          save={(m) => {
            save(m);
            close();
          }}
        />
      ) : edit === "draw" ? (
        <Draw
          recipe={current}
          close={close}
          save={(m) => {
            save(m);
            close();
          }}
        />
      ) : (
        <div className={large ? "w-full" : "max-w-sm"}>
          <button
            type="button"
            className={
              BUTTON +
              " block! w-full aspect-square " +
              (large ? "cursor-zoom-out!" : "cursor-zoom-in!")
            }
            data-map-scroll=""
            aria-expanded={large}
            aria-label={large ? "Reduce map" : "Enlarge map in chat"}
            title={large ? "Reduce map" : "Enlarge map in chat"}
            onClick={() => {
              expand(!large);
              requestAnimationFrame(() =>
                ref.current?.scrollIntoView({ block: "start" }),
              );
            }}
          >
            {visible && <Preview recipe={current} side={large ? 768 : 384} />}
          </button>
          <div className="flex flex-wrap gap-x-4 text-ember">
            <ArtView kind="map">
              <Preview recipe={current} side={1024} />
            </ArtView>
            <button
              className={BUTTON + " min-h-control"}
              title="Draw rooms, paths, walls and props on a new version"
              onClick={() => open("draw")}
            >
              <Brush size={16} />
              Draw on map
            </button>
            <button
              className={BUTTON + " min-h-control"}
              title="Adjust layout and export PNG, PDF or tabletop files"
              onClick={() => open("advanced")}
            >
              <SlidersHorizontal size={16} />
              Open map and export
            </button>
          </div>
          {recipe.layout === "Connected" && floors.length > 0 && (
            <details>
              <summary
                className="cursor-pointer text-ember"
                title="View, duplicate and export floors"
              >
                Floor {floor + 1} · Manage floors
              </summary>
              <div className="flex flex-wrap gap-x-3">
                <button
                  className={BUTTON + " min-h-control"}
                  title="Copy the top floor with linked stairs into a new version"
                  onClick={() => open("floor")}
                >
                  <Layers size={16} />
                  Add floor
                </button>
                <button
                  className={BUTTON + " min-h-control"}
                  disabled={pack.isPending}
                  title="Player PNG and Universal VTT files for every public floor, up to 768 px"
                  onClick={() => pack.mutate()}
                >
                  <Download size={16} />
                  {pack.isPending ? "Exporting…" : "Export floors"}
                </button>
              </div>
              {pack.error && <p role="alert">{String(pack.error)}</p>}
              {pack.data && <p role="status">Floors exported</p>}
            </details>
          )}
          {floors.length > 1 && (
            <div className="flex flex-wrap gap-2">
              {floors.map((level) => (
                <button
                  key={level}
                  className={
                    BUTTON +
                    " min-h-control px-2 text-muted aria-pressed:bg-hover aria-pressed:text-ember"
                  }
                  aria-pressed={floor === level}
                  title={"Preview floor " + (level + 1)}
                  onClick={() => view(level)}
                >
                  Floor {level + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
function NewFloor({ recipe, save, close }: Props & { close: () => void }) {
  const [next] = useState(() => addFloor(recipe));
  return next ? (
    <Draw recipe={next} save={save} close={close} fresh />
  ) : (
    <div>
      <p role="alert">
        No room to copy the top floor. Check for a visible landing, 12 floors,
        64 points or 128 layers.
      </p>
      <button className={BUTTON} onClick={close}>
        Back
      </button>
    </div>
  );
}
const Preview = memo(function Preview({
  recipe,
  side = 384,
}: {
  recipe: MapRecipe;
  side?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      ref.current
        ?.getContext("2d")
        ?.drawImage(renderMap(recipe, "player", side), 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [recipe, side]);
  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={recipe.theme + " · " + recipe.layout}
      width={side}
      height={side}
      className="w-full rounded-lg"
    />
  );
});
const icons = [
  Mountain,
  Route,
  BrickWall,
  Waves,
  Trees,
  DoorOpen,
  Flame,
  Table2,
  Bed,
  Droplets,
  Sprout,
  Milestone,
  Sun,
  MountainSnow,
];
function Draw({
  recipe,
  save,
  close,
  fresh,
}: Props & { close: () => void; fresh?: boolean }) {
  const [kind, pick] = useState<Mark["kind"]>("Room"),
    [points, plot] = useState<Point[]>([]),
    [edits, record] = useState<{ draft: MapRecipe; floor: number }[]>([]),
    [moving, move] = useState(false),
    [floor, view] = useState(recipe.floor ?? 0),
    [draft, replace] = useState(recipe);
  const floors = [
    ...new Set(draft.network?.nodes.map((n) => n.level ?? 0) ?? []),
  ].sort((a, b) => a - b);
  function set(next: MapRecipe) {
    record([...edits.slice(-19), { draft, floor }]);
    replace(next);
  }
  const visible = draft.floor === floor ? draft : { ...draft, floor };
  const marks = draft.marks ?? [],
    minimum = minPoints(kind),
    limit = marks.length >= 128;
  const undo = marks.findLastIndex((m) => m.floor === floor);
  function add(vertices: Point[]) {
    if (limit || vertices.length < minimum) return;
    set({ ...draft, marks: [...marks, { kind, points: vertices, floor }] });
    plot([]);
  }
  return (
    <section aria-label="Draw on map" className="max-w-md space-y-2">
      {fresh && (
        <p className="text-sm text-muted">Floor {floor + 1} · Stairs linked</p>
      )}
      <div className="flex flex-wrap gap-1">
        {floors.length > 1 &&
          floors.map((level) => (
            <button
              key={level}
              className={
                BUTTON + " min-h-control text-muted aria-pressed:text-ember"
              }
              aria-pressed={floor === level}
              disabled={!!points.length}
              title={"Edit floor " + (level + 1)}
              onClick={() => view(level)}
            >
              Floor {level + 1}
            </button>
          ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {draft.network && draft.layout === "Connected" && (
          <button
            className={ICON + " aria-pressed:text-ember aria-pressed:bg-hover"}
            title="Move or furnish rooms and stairs"
            aria-label="Edit rooms"
            aria-pressed={moving}
            onClick={() => {
              move(!moving);
              plot([]);
            }}
          >
            <Move size={17} />
          </button>
        )}
        {tools.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              title={name}
              aria-label={"Draw " + name}
              aria-pressed={!moving && kind === name}
              className={
                ICON + " aria-pressed:bg-hover aria-pressed:text-ember"
              }
              onClick={() => {
                move(false);
                pick(name);
                plot([]);
              }}
            >
              <Icon size={17} />
            </button>
          );
        })}
      </div>
      {moving && draft.network ? (
        <RoomHandles
          floor={floor}
          net={draft.network}
          update={(network) => set({ ...draft, network })}
        >
          <Preview recipe={visible} />
        </RoomHandles>
      ) : (
        <>
          <div className="relative">
            <Preview recipe={visible} />
            <svg
              className="absolute inset-0 w-full cursor-crosshair touch-none"
              viewBox="0 0 100 100"
              aria-label="Draw map points"
              onPointerDown={(e) => {
                if (e.button !== 0 || points.length >= 64 || limit) return;
                const r = e.currentTarget.getBoundingClientRect();
                const pos = (n: number) =>
                  Math.max(0, Math.min(100, Math.round(n * 1000) / 10));
                const next: Point[] = [
                  ...points,
                  [
                    pos((e.clientX - r.left) / r.width),
                    pos((e.clientY - r.top) / r.height),
                  ],
                ];
                if (minimum === 1) add(next);
                else plot(next);
              }}
            >
              <polyline
                points={points.map((x) => x.join(",")).join(" ")}
                fill={minimum === 3 ? "#ffc47555" : "none"}
                stroke="#ffc475"
                strokeWidth=".6"
              />
              {points.map(([x, y], i) => (
                <circle
                  key={i}
                  cx={x}
                  cy={y}
                  r={1}
                  stroke="#251819"
                  strokeWidth={0.3}
                  fill="#ffc475"
                />
              ))}
            </svg>
          </div>
          <p className="text-muted text-sm">
            {kind +
              " · " +
              (limit
                ? "Map full"
                : minimum === 1
                  ? "Click to place."
                  : minimum === 3
                    ? "Click corners, then add the shape."
                    : "Click along the path, then add it.")}
          </p>
        </>
      )}
      <div className="flex flex-wrap items-center gap-x-3">
        <button
          className={ICON}
          title="Undo the last point or edit"
          aria-label="Undo map drawing"
          disabled={!points.length && !edits.length && undo < 0}
          onClick={() => {
            if (points.length) plot(points.slice(0, -1));
            else if (edits.length) {
              replace(edits.at(-1)!.draft);
              view(edits.at(-1)!.floor);
              record(edits.slice(0, -1));
            } else set({ ...draft, marks: marks.filter((_, i) => i !== undo) });
          }}
        >
          <Undo2 size={16} />
        </button>
        {!moving && minimum > 1 && (
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={points.length < minimum || limit}
            onClick={() => add(points)}
          >
            <Check size={16} />
            Add {kind.toLowerCase()}
          </button>
        )}
        <button
          className={ACTION}
          disabled={(!fresh && draft === recipe) || !!points.length}
          title="Keep a separate copy in this conversation"
          onClick={() => save(visible)}
        >
          Save version
        </button>
        <button
          className={ICON}
          title="Discard drawing"
          aria-label="Discard drawing"
          onClick={close}
        >
          <X size={17} />
        </button>
      </div>
    </section>
  );
}
