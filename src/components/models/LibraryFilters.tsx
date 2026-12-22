import type { BatchItem } from "../../lib/utils/modelBatch";
import { useState, type ReactNode } from "react";
import { SlidersHorizontal, RotateCcw } from "lucide-react";
import { FIELD, BUTTON } from "../../lib/constants/styles";

const types = [
  "Chat",
  "Images",
  "LoRAs",
  "Vision",
  "Library search",
  "Dictation",
  "Voice",
  "Studio",
] as const;
export type Entry = BatchItem & {
  type: (typeof types)[number];
  keywords: string;
  row: ReactNode;
};
export const defaults = { query: "", status: "", type: "", sort: "" };
export type Filters = typeof defaults;
export function statusOf(item: Entry) {
  return item.installed
    ? "Installed"
    : item.blocked
      ? "Unavailable"
      : "Missing";
}
export function findModels(entries: Entry[], filters: Filters) {
  const words = filters.query.trim().toLowerCase().split(/\s+/);
  const matches = entries.filter((item) => {
    if (filters.status && filters.status !== statusOf(item)) return false;
    if (filters.type && filters.type !== item.type) return false;
    const text = [item.name, item.type, item.keywords].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  if (filters.sort === "name")
    matches.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
  if (filters.sort === "large" || filters.sort === "small")
    matches.sort((a, b) =>
      filters.sort === "large" ? b.bytes - a.bytes : a.bytes - b.bytes,
    );
  return matches;
}

export default function LibraryFilters({
  value,
  change,
  count,
  hideStatus = false,
}: {
  value: Filters;
  change: (v: Filters) => void;
  count?: number;
  hideStatus?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const chosen = [value.status, value.type, value.sort].filter(Boolean).length;
  return (
    <>
      <div className="@container">
        <div className="mt-3 flex flex-wrap gap-2">
          <div className="min-w-0 flex-1">
            <input
              type="search"
              className={FIELD}
              aria-label="Search models"
              placeholder="Search models"
              title="Search by model, voice or feature"
              value={value.query}
              onChange={(e) => change({ ...value, query: e.target.value })}
            />
          </div>
          <button
            className={
              BUTTON + " min-h-control px-2 text-ember @min-[46rem]:hidden"
            }
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <SlidersHorizontal size={16} />
            Filters{chosen > 0 ? " (" + chosen + ")" : ""}
          </button>
          <div
            className={
              (expanded ? "grid" : "hidden") +
              " w-full grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 @min-[46rem]:grid " +
              (hideStatus ? "@min-[46rem]:w-[23rem]" : "@min-[46rem]:w-[33rem]")
            }
          >
            {!hideStatus && (
              <select
                className={FIELD}
                aria-label="Model status"
                value={value.status}
                onChange={(e) => change({ ...value, status: e.target.value })}
              >
                <option value="">All statuses</option>
                <option>Installed</option>
                <option>Missing</option>
                <option>Unavailable</option>
              </select>
            )}
            <select
              className={FIELD}
              aria-label="Model type"
              value={value.type}
              onChange={(e) => change({ ...value, type: e.target.value })}
            >
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select
              className={FIELD}
              aria-label="Sort models"
              value={value.sort}
              onChange={(e) => change({ ...value, sort: e.target.value })}
            >
              <option value="">Default order</option>
              <option value="large">Largest first</option>
              <option value="small">Smallest first</option>
              <option value="name">Name A–Z</option>
            </select>
          </div>
        </div>
      </div>
      {count !== undefined && (
        <div className="flex items-center justify-between gap-2 border-b border-line text-caption text-muted">
          <span aria-live="polite">
            {count === 0
              ? "No matching models"
              : count === 1
                ? "1 model"
                : count + " models"}
          </span>
          <button
            className={BUTTON + " min-h-control text-ember"}
            onClick={() => change(defaults)}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        </div>
      )}
    </>
  );
}
