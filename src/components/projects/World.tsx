import WorldIssues from "./WorldIssues";
import { visiblePin } from "../../lib/utils/portableAdventure";
import { MediaTargets } from "../chat/MediaDrag";
import { sceneLinks } from "../../lib/utils/mediaLinks";
import { entryFields as fields } from "../../lib/utils/world";
import { CampaignBranches } from "./CampaignBranches";
import { useEntryLink } from "./Campaign";
import Chronicle from "./Chronicle";
import Adventure from "./Adventure";
import { Presenter } from "./Audience";
import Restore from "../shared/Restore";
import { useLayoutEffect, useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { modelOptions } from "../../lib/queries/desktop";
import { useEditableRecord } from "./EditHistory";
import { infer } from "../../lib/queries/intelligence";
import type { Project } from "../../lib/queries/projects";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import { voiceChoices } from "../voice/ChoiceSearch";
import Sheet from "../shared/Sheet";
import {
  BUTTON,
  ACTION,
  ROW,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";

const types = [
  "Scene",
  "Character",
  "Location",
  "Faction",
  "Item",
  "Event",
  "Quest",
  "Map",
  "Template",
];
export type Entry = {
  state?: string;
  parents?: string[];
  ordinal?: number;
  notes?: string;
  fog?: number[];
  parent?: string;
  fields?: Record<string, string>;
  id: string;
  type: string;
  name: string;
  description: string;
  detail: string;
  image?: number;
  art?: string;
  music?: number;
  ambience?: number;
  cues: number[];
  speaker?: string;
  links: string[];
  pins: { x: number; y: number; target: string }[];
  date?: string;
  note?: string;
  book?: number;
  dialogue?: string;
};
type Props = {
  p: Project;
  images: Artwork[];
  audio: RecordTake[];
  docs: { id: number; name: string }[];
  read: (id: number) => void;
  insert: (s: string) => void;
};
const hints: Record<string, string> = {
  Scene: "Atmosphere, weather and stage directions",
  Character: "Traits, motivations, appearance and inventory",
  Location: "Terrain, landmarks and residents",
  Faction: "Goals, rivals and allies",
  Item: "Properties, owner and quantity",
  Event: "Participants and consequences",
  Quest: "Objectives and progress",
  Map: "Legend and travel routes",
  Template: "Custom fields and prompts",
};
function text(e: Entry) {
  return [
    e.name,
    e.description,
    e.detail,
    e.dialogue,
    ...Object.entries(e.fields ?? {}).map(([k, v]) => k + " · " + v),
  ]
    .filter(Boolean)
    .join("\n");
}
function Voice({ entry }: { entry: Entry }) {
  const speak = useMutation({
    mutationFn: () =>
      invoke("speak", {
        text: entry.dialogue || entry.description,
        speed: 180,
        speaker: entry.speaker || null,
        stream: null,
      }),
  });
  const talking = useRef(false);
  useEffect(
    () => () => {
      if (talking.current) void invoke("voice_control", { cancel: true });
    },
    [],
  );
  return (
    <>
      <button
        disabled={!entry.description && !entry.dialogue}
        className={BUTTON}
        onClick={() => {
          if (speak.isPending) void invoke("voice_control", { cancel: true });
          else {
            talking.current = true;
            speak.mutate(undefined, {
              onSettled: () => {
                talking.current = false;
              },
            });
          }
        }}
      >
        {speak.isPending ? "Stop narration" : "Read aloud"}
      </button>
      {speak.error && <p role="alert">{String(speak.error)}</p>}
    </>
  );
}
function Sound({
  id,
  loop = false,
  title,
}: {
  id: number;
  loop?: boolean;
  title: string;
}) {
  const ref = useRef<HTMLAudioElement>(null),
    [error, fail] = useState("");
  const audio = useQuery({
    queryKey: ["stage-audio", id],
    gcTime: 0,
    queryFn: () => invoke<ArrayBuffer>("studio_audio", { id }),
  });
  useEffect(() => {
    if (!audio.data || !ref.current) return;
    const player = ref.current,
      url = URL.createObjectURL(new Blob([audio.data], { type: "audio/wav" }));
    player.src = url;
    player.volume = loop ? 0.45 : 0.9;
    if (loop) void player.play().catch(() => fail("Press play to start."));
    return () => {
      player.pause();
      URL.revokeObjectURL(url);
    };
  }, [audio.data, loop]);
  return (
    <div className="min-w-0 text-sm">
      <audio ref={ref} controls={loop} loop={loop} className="w-full" />
      {!loop && (
        <button
          className={ROW + " bg-hover"}
          onClick={() => {
            const player = ref.current!;
            player.currentTime = 0;
            void player.play().catch((e) => fail(String(e)));
          }}
        >
          {title}
        </button>
      )}
      {loop && title}
      {(error || audio.error) && (
        <p role="alert">{error || String(audio.error)}</p>
      )}
    </div>
  );
}
function Picture({
  entry,
  move,
  show,
  place,
  fog,
  relocate,
}: {
  entry: Entry;
  move: (id: string) => void;
  show: Entry[];
  place?: (x: number, y: number) => void;
  fog?: (n: number) => void;
  relocate?: (i: number, x: number, y: number) => void;
}) {
  const [zoom, scale] = useState(1),
    [measure, mark] = useState<number[]>([]);
  const img = useQuery({
    queryKey: ["stage-picture", entry.image],
    gcTime: 0,
    enabled: !!entry.image && !entry.art,
    queryFn: () => invoke<string>("canvas_image", { id: entry.image }),
  });
  const src =
    entry.art ?? (img.data ? "data:image/png;base64," + img.data : "");
  if (!src) return img.error ? <p role="alert">{String(img.error)}</p> : null;
  return (
    <div className="space-y-2">
      {relocate && (
        <div className="flex flex-wrap gap-2">
          <button
            className={BUTTON}
            onClick={() => scale(Math.min(4, zoom + 0.5))}
          >
            Zoom in
          </button>
          <button
            className={BUTTON}
            onClick={() => scale(Math.max(1, zoom - 0.5))}
          >
            Zoom out
          </button>
          <button className={BUTTON} onClick={() => mark([])}>
            Clear measurement
          </button>
          <span>
            Drag pins to reposition. Click two points without a pin target to
            measure.
          </span>
          {measure.length === 4 && (
            <span>
              {Math.hypot(
                measure[0] - measure[2],
                measure[1] - measure[3],
              ).toFixed(1)}
              % of map width
            </span>
          )}
        </div>
      )}
      <div className="overflow-auto max-h-[60dvh]">
        <div style={{ width: zoom * 100 + "%" }} className="relative mx-auto">
          <img
            src={src}
            draggable={false}
            onDragOver={(e) => {
              if (relocate) e.preventDefault();
            }}
            onDrop={(e) => {
              if (!relocate) return;
              e.preventDefault();
              const i = e.dataTransfer.getData("application/x-ash-pin");
              if (!i) return;
              const r = e.currentTarget.getBoundingClientRect();
              relocate(
                Number(i),
                (100 * (e.clientX - r.left)) / r.width,
                (100 * (e.clientY - r.top)) / r.height,
              );
            }}
            alt={entry.name}
            className={
              "block w-full rounded-xl " + (place ? "cursor-crosshair" : "")
            }
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              if (!place && relocate) {
                const coord = [
                  (100 * (e.clientX - r.left)) / r.width,
                  (100 * (e.clientY - r.top)) / r.width,
                ];
                mark(measure.length === 2 ? [...measure, ...coord] : coord);
              }
              place?.(
                ((e.clientX - r.left) * 100) / r.width,
                ((e.clientY - r.top) * 100) / r.height,
              );
            }}
          />
          {fog || entry.fog?.length
            ? Array.from({ length: 100 }, (_, n) => {
                const hidden = entry.fog?.includes(n);
                return fog ? (
                  <button
                    key={n}
                    type="button"
                    className={
                      "absolute border border-white/30 " +
                      (hidden ? "bg-black/70" : "bg-transparent")
                    }
                    aria-label={"Map square " + (n + 1)}
                    aria-pressed={!!hidden}
                    onClick={() => fog(n)}
                    style={{
                      width: "10%",
                      height: "10%",
                      left: (n % 10) * 10 + "%",
                      top: Math.floor(n / 10) * 10 + "%",
                    }}
                  />
                ) : hidden ? (
                  <div
                    key={n}
                    className={
                      "absolute pointer-events-none " +
                      (relocate ? "bg-black/40" : "bg-black")
                    }
                    style={{
                      width: "10%",
                      height: "10%",
                      left: (n % 10) * 10 + "%",
                      top: Math.floor(n / 10) * 10 + "%",
                    }}
                  />
                ) : null;
              })
            : null}
          {!fog &&
            entry.pins.map((pin, i) =>
              !relocate && !visiblePin(pin, entry.fog) ? null : (
                <button
                  key={i}
                  draggable={!!relocate}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/x-ash-pin", String(i))
                  }
                  style={{ left: pin.x + "%", top: pin.y + "%" }}
                  className={
                    BUTTON +
                    " absolute -translate-x-1/2 -translate-y-1/2 bg-ember text-coal px-2"
                  }
                  onClick={() => move(pin.target)}
                >
                  {show.find((t) => t.id === pin.target)?.name ?? "?"}
                </button>
              ),
            )}
        </div>
      </div>
    </div>
  );
}
function Stage({
  entry,
  entries,
  move,
  close,
  audio,
}: {
  entry: Entry;
  entries: Entry[];
  move: (id: string) => void;
  close: () => void;
  audio: RecordTake[];
}) {
  const [clean, hide] = useState(false);
  useLayoutEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        document.querySelector("dialog[open]") ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      )
        return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        step(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, [entry, entries, close]);
  const display = useMutation({
    mutationFn: (second: boolean) =>
      invoke("stage_window", { mode: second ? "next" : "full" }),
  });
  useEffect(
    () => () => {
      void invoke("stage_window", { mode: "restore" }).catch(() => {});
    },
    [],
  );
  const scenes = entries.filter((e) => e.type === "Scene");
  const at = scenes.indexOf(entry);
  function step(by: number) {
    if (scenes.length)
      move(scenes[(Math.max(0, at) + by + scenes.length) % scenes.length].id);
  }
  return (
    <Sheet
      full
      close={close}
      title={entry.name}
      description={entry.type + " · Presentation"}
    >
      <div className="mx-auto max-w-6xl space-y-4">
        <div key={entry.id} className="stage-enter space-y-3">
          <Picture entry={entry} move={move} show={entries} />
          <p className="whitespace-pre-wrap text-center font-display text-2xl wrap-anywhere">
            {entry.description}
          </p>
          {entry.dialogue && (
            <blockquote className="text-center text-xl italic text-ember">
              {entry.dialogue}
            </blockquote>
          )}
          <div className={clean ? "hidden" : "grid sm:grid-cols-2 gap-3"}>
            {entry.ambience && (
              <Sound loop title="Ambience" id={entry.ambience} />
            )}
            {entry.music && <Sound loop title="Music" id={entry.music} />}
            {entry.cues.map((id) => (
              <Sound
                key={id}
                id={id}
                title={audio.find((t) => t.id === id)?.prompt ?? "Effect"}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-4 justify-center text-sm">
          <button className={BUTTON} onClick={() => hide(!clean)}>
            {clean ? "Show controls" : "Hide controls"}
          </button>
          {!clean && (
            <>
              <button
                className={BUTTON}
                disabled={!scenes.length}
                onClick={() => step(-1)}
              >
                Previous scene
              </button>
              <button
                className={ACTION}
                disabled={!scenes.length}
                onClick={() => step(1)}
              >
                Next scene
              </button>
              <Voice key={entry.id} entry={entry} />
              <button
                className={BUTTON}
                disabled={display.isPending}
                onClick={() => display.mutate(false)}
              >
                Full screen
              </button>
              <button
                className={BUTTON}
                disabled={display.isPending}
                onClick={() => display.mutate(true)}
              >
                Move to next display
              </button>
              {entries
                .filter((e) => entry.links.includes(e.id))
                .map((e) => (
                  <button
                    key={e.id}
                    className={BUTTON + " text-ember"}
                    onClick={() => move(e.id)}
                  >
                    {e.name}
                  </button>
                ))}
            </>
          )}
        </div>
        {display.error && <p role="alert">{String(display.error)}</p>}
      </div>
    </Sheet>
  );
}
export default function World(props: Props) {
  const [version, bump] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [expanded, toggle] = useState(false);
  useEffect(() => {
    const reload = (event: Event) => {
      if ((event as CustomEvent).detail === props.p.id) bump((v) => v + 1);
    };
    const lock = (event: Event) => {
      const { scope, busy } = (event as CustomEvent).detail;
      if (scope === props.p.id) setSwitching(busy);
    };
    window.addEventListener("campaign-switch", lock);
    window.addEventListener("campaign-restored", reload);
    return () => {
      window.removeEventListener("campaign-switch", lock);
      window.removeEventListener("campaign-restored", reload);
    };
  }, [props.p.id]);
  return (
    <WorldEditor
      key={version}
      {...props}
      switching={switching}
      expanded={expanded}
      toggle={toggle}
    />
  );
}
function WorldEditor({
  p,
  images,
  audio,
  docs,
  read,
  insert,
  switching,
  expanded,
  toggle,
}: Props & {
  switching: boolean;
  expanded: boolean;
  toggle: (v: boolean) => void;
}) {
  const world = useEditableRecord<Entry[]>(p.id, "world", []);
  const entries = world.value;
  const [id, move] = useState(""),
    [type, kind] = useState("Scene"),
    [present, play] = useState(false),
    [target, point] = useState(""),
    [template, chooseTemplate] = useState(""),
    [query, search] = useState("");
  const current = entries.find((e) => e.id === id) ?? entries[0];
  const [paintingFog, veil] = useState(false);
  const link = useEntryLink(p.id, entries, world.ready, move, search);
  const status = useQuery({
    queryKey: ["stage-voices"],
    enabled: expanded,
    queryFn: () =>
      invoke<{
        speakers: string[];
        locales: Record<string, string>;
        kokoro: boolean;
      }>("voice_status"),
  });
  const models = useQuery(modelOptions);
  const model = p.model || models.data?.[0]?.id;
  function update(data: Partial<Entry>) {
    const field = Object.keys(data)[0];
    world.set(
      entries.map((e) => (e === current ? { ...e, ...data } : e)),
      current &&
        ["name", "description", "detail", "notes", "state"].includes(field)
        ? current.id + ":" + field
        : undefined,
    );
  }
  function add(copy?: Entry) {
    const item: Entry = {
      name: "New " + type,
      description: "",
      detail: "",
      links: [],
      pins: [],
      cues: [],
      ...copy,
      type: copy?.type === "Template" ? type : (copy?.type ?? type),
      id: crypto.randomUUID(),
    };
    if (copy)
      item.name =
        copy.name + (copy.type === "Template" ? " · " + type : " · variant");
    world.set([...entries, item]);
    move(item.id);
    search("");
  }
  const importArt = useMutation({
    mutationFn: async (f: File) => {
      if (f.size > 15000000) throw Error("Choose an image under 15 MB.");
      const img = new Image(),
        url = URL.createObjectURL(f);
      img.src = url;
      try {
        await img.decode();
        const canvas = document.createElement("canvas"),
          ratio = Math.min(1, 1800 / Math.max(img.width, img.height));
        canvas.width = img.width * ratio;
        canvas.height = img.height * ratio;
        canvas
          .getContext("2d")!
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        update({ image: undefined, art: canvas.toDataURL("image/jpeg", 0.92) });
      } finally {
        URL.revokeObjectURL(url);
      }
    },
  });
  const review = useMutation({
    mutationFn: () =>
      infer(
        model!,
        "Find contradictions in these fictional records and suggest corrections. Cite names and mark uncertainties.",
        entries.map(text).join("\n\n"),
      ),
  });
  const toggleList = <T,>(values: T[], v: T) =>
    values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
  const selector = (
    label: string,
    key: "music" | "ambience" | "image" | "book",
    items: { id: number; name: string }[],
  ) => (
    <label>
      {label}
      <select
        className={LABELED_FIELD}
        value={current[key] ?? ""}
        onChange={(e) =>
          update({
            [key]: Number(e.target.value) || undefined,
            ...(key === "image" ? { art: undefined } : {}),
          })
        }
      >
        <option value="">None</option>
        {items.map((i) => (
          <option key={i.id} value={i.id}>
            {i.name}
          </option>
        ))}
      </select>
    </label>
  );
  const recordings = audio.map((t) => ({ id: t.id, name: t.prompt }));
  const editor = (
    <details
      ref={link.panel}
      open={expanded}
      className="my-4 space-y-3 text-sm"
      onToggle={(e) => {
        if (e.target === e.currentTarget) toggle(e.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer text-ember">
        Scene Builder and world · {entries.length}
      </summary>
      {link.missing && (
        <p role="alert">This cited entry is no longer available.</p>
      )}
      {expanded && (
        <fieldset
          className="min-w-0 space-y-3"
          disabled={!world.ready || importArt.isPending || switching}
        >
          {world.history}
          <CampaignBranches scope={p.id} entry={current?.id} />
          <div className="flex items-end gap-3 flex-wrap">
            <label className="flex-1">
              New entry type
              <select
                className={LABELED_FIELD}
                value={type}
                onChange={(e) => kind(e.target.value)}
              >
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            {entries.some((e) => e.type === "Template") && (
              <label>
                From template
                <select
                  className={LABELED_FIELD}
                  value={template}
                  onChange={(e) => chooseTemplate(e.target.value)}
                >
                  <option value="">Blank</option>
                  {entries
                    .filter((e) => e.type === "Template")
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                </select>
              </label>
            )}
            <button
              className={ACTION}
              onClick={() => add(entries.find((e) => e.id === template))}
            >
              Add entry
            </button>
          </div>
          {current && (
            <>
              <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <section className="min-w-0">
                  <label>
                    Find entries
                    <input
                      className={LABELED_FIELD}
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </label>
                  <div className="max-h-60 overflow-auto">
                    {entries
                      .filter((e) =>
                        text(e).toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((e) => (
                        <button
                          className={ROW + " aria-pressed:bg-hover"}
                          aria-pressed={e === current}
                          key={e.id}
                          onClick={() => move(e.id)}
                        >
                          <span className="truncate">
                            {e.type} · {e.name}
                          </span>
                        </button>
                      ))}
                  </div>
                  <details>
                    <summary className="cursor-pointer text-ember">
                      Timeline
                    </summary>
                    {entries
                      .filter((e) => e.date)
                      .sort((a, b) =>
                        a.ordinal != null && b.ordinal != null
                          ? a.ordinal - b.ordinal
                          : a.date!.localeCompare(b.date!, undefined, {
                              numeric: true,
                            }),
                      )
                      .map((e) => (
                        <button
                          key={e.id}
                          className={ROW}
                          onClick={() => move(e.id)}
                        >
                          {e.date} · {e.name}
                        </button>
                      ))}
                  </details>
                  <WorldIssues
                    entries={entries}
                    current={current}
                    update={update}
                    move={(id) => {
                      search("");
                      move(id);
                    }}
                  />
                  <button
                    className={BUTTON}
                    disabled={!model || review.isPending}
                    onClick={() => review.mutate()}
                  >
                    Check consistency
                  </button>
                </section>
                <div className="min-w-0 space-y-3">
                  <label className="block">
                    Entry name
                    <input
                      className={LABELED_FIELD}
                      maxLength={100}
                      value={current.name}
                      onChange={(e) => update({ name: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    Public description
                    <textarea
                      className={LABELED_FIELD}
                      maxLength={6000}
                      value={current.description}
                      onChange={(e) => update({ description: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    {hints[current.type]}
                    <textarea
                      className={LABELED_FIELD}
                      maxLength={6000}
                      value={current.detail}
                      onChange={(e) => update({ detail: e.target.value })}
                    />
                  </label>
                  <div className="flex flex-wrap gap-3">
                    <button className={ACTION} onClick={() => play(true)}>
                      Present
                    </button>
                    <button className={BUTTON} onClick={() => add(current)}>
                      Create variant
                    </button>
                    <button
                      className={BUTTON}
                      onClick={() => insert(text(current))}
                    >
                      Insert into chat
                    </button>
                  </div>
                </div>
              </div>
              <Chronicle
                scope={p.id}
                entries={entries}
                current={current}
                update={update}
                move={move}
              />
              {review.data && (
                <p className="whitespace-pre-wrap">{review.data}</p>
              )}
              <details className="space-y-3">
                <summary className="cursor-pointer text-ember">
                  Entry sheet
                </summary>
                <label className="block">
                  Parent location
                  <select
                    className={LABELED_FIELD}
                    value={current.parent ?? ""}
                    onChange={(e) => update({ parent: e.target.value })}
                  >
                    <option value="">None</option>
                    {entries
                      .filter(
                        (e) =>
                          e.id !== current.id &&
                          ["Location", "Map"].includes(e.type),
                      )
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </select>
                </label>
                {(fields[current.type] ?? []).map((field) => (
                  <label key={field} className="block">
                    {field}
                    <textarea
                      className={LABELED_FIELD}
                      value={current.fields?.[field] ?? ""}
                      maxLength={1500}
                      onChange={(e) =>
                        update({
                          fields: {
                            ...current.fields,
                            [field]: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
                <label className="block">
                  Presenter notes
                  <textarea
                    className={LABELED_FIELD}
                    value={current.notes ?? ""}
                    onChange={(e) => update({ notes: e.target.value })}
                  />
                </label>
                <p>
                  Notes stay off the audience screen. They are saved with the
                  project and included in project exports.
                </p>
              </details>
              <Adventure
                library={{
                  images: images.map((i) => i.id),
                  audio: audio.map((t) => t.id),
                }}
                scope={p.id}
                model={model}
                entries={entries}
                current={current}
                move={move}
              />
              <Presenter entry={current} />
              <details className="space-y-3">
                <summary className="cursor-pointer text-ember">
                  Artwork, map and links
                </summary>
                <div className="grid grid-cols-2 gap-3">
                  {selector(
                    "Project image",
                    "image",
                    images.map((i) => ({
                      id: i.id,
                      name: i.request.description || i.request.prompt,
                    })),
                  )}
                  <label>
                    Import artwork
                    <input
                      className={LABELED_FIELD}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) importArt.mutate(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <label>
                    Timeline date or order
                    <input
                      className={LABELED_FIELD}
                      value={current.date ?? ""}
                      onChange={(e) =>
                        update({ date: e.target.value, ordinal: undefined })
                      }
                    />
                  </label>
                  <label>
                    Pin destination
                    <select
                      className={LABELED_FIELD}
                      value={target}
                      onChange={(e) => point(e.target.value)}
                    >
                      <option value="">Select then click artwork</option>
                      {entries
                        .filter((e) => e !== current)
                        .map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {selector("Document", "book", docs)}
                  <label>
                    Notebook page
                    <select
                      value={current.note ?? ""}
                      className={LABELED_FIELD}
                      onChange={(e) => update({ note: e.target.value })}
                    >
                      <option value="">None</option>
                      {p.workspace?.pages?.map((n) => (
                        <option key={n.id} value={n.id}>
                          {n.title}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {current.note && (
                  <p className="whitespace-pre-wrap">
                    {
                      p.workspace?.pages?.find((n) => n.id === current.note)
                        ?.text
                    }
                  </p>
                )}
                {current.book && (
                  <button
                    className={BUTTON}
                    onClick={() => read(current.book!)}
                  >
                    Read linked document
                  </button>
                )}
                {(current.art || current.image) && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={BUTTON}
                      onClick={() =>
                        update({
                          fog: Array.from({ length: 100 }, (_, n) => n),
                        })
                      }
                    >
                      Hide whole map
                    </button>
                    <button
                      className={BUTTON}
                      onClick={() => update({ fog: [] })}
                    >
                      Reveal whole map
                    </button>
                    <button
                      className={BUTTON}
                      aria-pressed={paintingFog}
                      onClick={() => veil(!paintingFog)}
                    >
                      {paintingFog ? "Finish fog" : "Edit fog of war"}
                    </button>
                  </div>
                )}
                <Picture
                  fog={
                    paintingFog
                      ? (n) => update({ fog: toggleList(current.fog ?? [], n) })
                      : undefined
                  }
                  entry={current}
                  key={current.id}
                  relocate={(i, x, y) =>
                    update({
                      pins: current.pins.map((pin, j) =>
                        i === j ? { ...pin, x, y } : pin,
                      ),
                    })
                  }
                  show={entries}
                  move={move}
                  place={
                    target &&
                    entries.some((e) => e.id === target && e !== current)
                      ? (x, y) =>
                          update({ pins: [...current.pins, { x, y, target }] })
                      : undefined
                  }
                />
                {current.pins.length > 0 && (
                  <button
                    className={BUTTON}
                    onClick={() => update({ pins: current.pins.slice(0, -1) })}
                  >
                    Remove last pin
                  </button>
                )}
                {entries
                  .filter((e) => e !== current)
                  .map((e) => (
                    <label key={e.id} className="block">
                      <input
                        type="checkbox"
                        className={CHECKBOX}
                        checked={current.links.includes(e.id)}
                        onChange={() =>
                          update({ links: toggleList(current.links, e.id) })
                        }
                      />{" "}
                      Link {e.type} · {e.name}
                    </label>
                  ))}
              </details>
              <details className="space-y-3">
                <summary className="cursor-pointer text-ember">
                  Music, ambience and narration
                </summary>
                <div className="grid grid-cols-2 gap-3">
                  {selector("Background music", "music", recordings)}
                  {selector("Looping ambience", "ambience", recordings)}
                </div>
                <label className="block">
                  Narration or dialogue
                  <textarea
                    className={LABELED_FIELD}
                    value={current.dialogue ?? ""}
                    maxLength={2500}
                    onChange={(e) => update({ dialogue: e.target.value })}
                  />
                </label>
                <label className="block">
                  Narrator voice
                  <select
                    className={LABELED_FIELD}
                    value={current.speaker ?? ""}
                    onChange={(e) => update({ speaker: e.target.value })}
                  >
                    {voiceChoices(
                      status.data?.speakers ?? [],
                      status.data?.locales ?? {},
                    )
                      .filter(
                        (v) =>
                          !v.value.startsWith("kokoro:") || status.data?.kokoro,
                      )
                      .map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Voice key={current.id} entry={current} />
                <p>
                  Soundboard · select project takes to trigger during
                  presentation
                </p>
                {audio.map((t) => (
                  <label key={t.id} className="block">
                    <input
                      className={CHECKBOX}
                      type="checkbox"
                      checked={current.cues.includes(t.id)}
                      onChange={() =>
                        update({ cues: toggleList(current.cues, t.id) })
                      }
                    />{" "}
                    {t.prompt}
                  </label>
                ))}
              </details>
              <button
                className={BUTTON + " text-danger"}
                onClick={() => {
                  if (
                    window.confirm("Delete this entry and remove its links?")
                  ) {
                    world.set(
                      entries
                        .filter((e) => e !== current)
                        .map((e) => ({
                          ...e,
                          parent:
                            e.parent === current.id ? undefined : e.parent,
                          pins: e.pins.filter(
                            (pin) => pin.target !== current.id,
                          ),
                          parents: e.parents?.filter((x) => x !== current.id),
                          links: e.links.filter((x) => x !== current.id),
                        })),
                    );
                    move("");
                    point("");
                    chooseTemplate("");
                  }
                }}
              >
                Delete entry
              </button>
              {present && (
                <Stage
                  entry={current}
                  entries={entries}
                  move={move}
                  audio={audio}
                  close={() => play(false)}
                />
              )}
            </>
          )}
        </fieldset>
      )}
      <Restore<{ value: Entry[] }>
        scope={p.id}
        kind="world"
        apply={(v) => world.set(v.value)}
      />
      {(world.error || review.error || importArt.error) && (
        <p role="alert">
          {String(world.error || review.error || importArt.error)}
        </p>
      )}
    </details>
  );
  return (
    <>
      {expanded &&
        current &&
        world.ready &&
        !importArt.isPending &&
        !switching &&
        !present && (
          <MediaTargets
            position="top-32"
            heading={current.name}
            choices={(asset) =>
              sceneLinks(asset, current, images, audio).map((option) => ({
                label: option.label,
                apply: () => update(option.change),
              }))
            }
          />
        )}
      {editor}
    </>
  );
}
