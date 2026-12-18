import { ProjectContext } from "../../lib/queries/projects";
import { useContext, useState } from "react";
import { SlidersHorizontal, FolderPlus } from "lucide-react";
import {
  FIELD,
  BUTTON,
  ICON,
  ACTION,
  CHECKBOX,
} from "../../lib/constants/styles";
import type { Settings } from "../../lib/queries/useHistorySettings";
import Sheet from "./Sheet";

type Metadata = {
  model: string;
  text: string;
  seed: number;
  lora?: string;
  preset?: string;
  duration?: string;
};
const unique = (values: string[]) =>
  Array.from(new Set(values)).sort((a, b) => a.localeCompare(b));
const initial = {
  query: "",
  model: "",
  lora: "",
  preset: "",
  duration: "",
  collection: "",
  order: "",
};
export function useHistorySearch<T extends { id: number }>(
  rows: T[] | undefined,
  s: Settings,
  only: boolean,
  describe: (item: T) => Metadata,
) {
  const project = useContext(ProjectContext);
  const [filters, set] = useState({
    ...initial,
    collection: project?.[s.library] ?? "",
  });
  const entries = (rows ?? []).map((item) => ({
    item,
    meta: describe(item),
    groups: s.groups[item.id] ?? [],
  }));
  const options = (
    key: keyof Pick<Metadata, "model" | "lora" | "preset" | "duration">,
  ) => unique(entries.flatMap(({ meta }) => (meta[key] ? [meta[key]] : [])));
  const collections = unique(entries.flatMap((e) => e.groups));
  const words = filters.query.trim().toLowerCase().split(/\s+/);
  const items = entries
    .filter(({ item, meta, groups }) => {
      if (only && !s.has(item.id)) return false;
      if (filters.collection && !groups.includes(filters.collection))
        return false;
      if (
        (["model", "lora", "preset", "duration"] as const).some(
          (key) => filters[key] && filters[key] !== meta[key],
        )
      )
        return false;
      const text = [...Object.values(meta), ...groups].join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    })
    .map((e) => e.item);
  if (filters.order) items.reverse();
  return {
    items,
    filters,
    set,
    options,
    collections,
    total: entries.filter((e) => !only || s.has(e.item.id)).length,
  };
}

export function HistorySearch({
  search,
  canvas = false,
}: {
  search: ReturnType<typeof useHistorySearch>;
  canvas?: boolean;
}) {
  const { filters: f, set, options, collections, total, items } = search;
  const [open, toggle] = useState(false);
  const active = Object.values(f).some(Boolean);
  const field = (
    key: Exclude<keyof typeof f, "query">,
    label: string,
    values: string[],
  ) => (
    <select
      aria-label={label}
      className={FIELD + " min-w-0"}
      value={f[key]}
      onChange={(e) => set({ ...f, [key]: e.target.value })}
    >
      <option value="">{label}</option>
      {unique([...values, ...(f[key] ? [f[key]] : [])]).map((v) => (
        <option key={v} value={v}>
          {v}
        </option>
      ))}
    </select>
  );
  return (
    <div className="mb-4 space-y-2 text-sm">
      <div className="flex items-center gap-2">
        <input
          aria-label="Search history"
          className={FIELD + " min-w-0 flex-1"}
          placeholder={
            canvas
              ? "Search prompts, models, LoRAs or seeds…"
              : "Search prompts, models or seeds…"
          }
          value={f.query}
          onChange={(e) => set({ ...f, query: e.target.value })}
        />
        <button
          className={
            BUTTON +
            " min-h-control px-2 " +
            (open ? "text-ember" : "text-muted")
          }
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <SlidersHorizontal size={16} />
          Filters
        </button>
      </div>
      {open && (
        <div
          className={
            "grid grid-cols-2 gap-2 " + (canvas ? "md:grid-cols-3" : "")
          }
        >
          {field("model", "All models", options("model"))}
          {canvas ? (
            <>
              {field("lora", "All LoRAs", options("lora"))}
              {field("preset", "All presets", options("preset"))}
            </>
          ) : (
            field("duration", "All durations", options("duration"))
          )}
          {field("collection", "All collections", collections)}
          {field("order", "Newest first", ["Oldest first"])}
        </div>
      )}
      {active && (
        <div className="flex items-center justify-between gap-2">
          <span role="status" className="text-muted">
            {f.collection && f.collection + " · "}
            {items.length ? items.length + " of " + total : "No matches"}
          </span>
          <button
            className={BUTTON + " text-ember min-h-control"}
            onClick={() => set(initial)}
          >
            Clear search and filters
          </button>
        </div>
      )}
    </div>
  );
}

export function Organise({
  id,
  settings: s,
  names,
}: {
  id: number;
  settings: Settings;
  names: string[];
}) {
  const [open, toggle] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [name, setName] = useState("");
  if (!s.has(id)) return null;
  const added = name.trim();
  function save() {
    const next = added ? unique([...draft, added]) : draft;
    s.change(
      { type: "collections", id, names: next },
      { onSuccess: () => toggle(false) },
    );
  }
  return (
    <>
      <button
        className={ICON}
        title="Edit collections"
        aria-label="Edit collections"
        disabled={s.busy}
        onClick={() => {
          setDraft(s.groups[id] ?? []);
          setName("");
          toggle(true);
        }}
      >
        <FolderPlus size={17} />
      </button>
      {open && (
        <Sheet
          title="Collections"
          description="Choose collections for this favourite. Untick a name to remove it from that collection."
          close={() => toggle(false)}
        >
          <div className="max-h-48 overflow-auto">
            {names.map((n) => (
              <label
                key={n}
                className="flex min-h-control items-center gap-3 text-sm wrap-anywhere"
              >
                <input
                  type="checkbox"
                  className={CHECKBOX}
                  checked={draft.includes(n)}
                  onChange={(e) =>
                    setDraft(
                      e.target.checked
                        ? [...draft, n]
                        : draft.filter((v) => v !== n),
                    )
                  }
                />
                {n}
              </label>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <input
              aria-label="New collection"
              placeholder="New collection name"
              className={FIELD + " mt-3"}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
            />
            {s.error && (
              <p role="alert" className="text-danger">
                {String(s.error)}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-5">
              <button
                type="button"
                className={BUTTON}
                onClick={() => toggle(false)}
              >
                Cancel
              </button>
              <button type="submit" disabled={s.busy} className={ACTION}>
                Save collections
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </>
  );
}
