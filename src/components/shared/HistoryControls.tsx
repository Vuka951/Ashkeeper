import { Star } from "lucide-react";
import { useState } from "react";
import type { Settings } from "../../lib/queries/useHistorySettings";
import { BUTTON, FIELD, ICON } from "../../lib/constants/styles";

export function Favourite({
  settings: s,
  id,
  disabled = false,
  overlay = false,
}: {
  settings: Settings;
  id: number;
  disabled?: boolean;
  overlay?: boolean;
}) {
  const active = s.has(id);
  const title = active ? "Remove from favourites" : "Add to favourites";
  return (
    <button
      type="button"
      className={
        ICON +
        (active ? " text-ember!" : "") +
        (overlay
          ? " absolute right-1 top-1 bg-black/70 hover:bg-black/90! text-white"
          : "")
      }
      aria-pressed={active}
      aria-label={title}
      title={title}
      disabled={disabled || s.busy}
      onClick={() => s.change({ type: "favourite", id, value: !active })}
    >
      <Star size={18} fill={active ? "currentColor" : "none"} />
    </button>
  );
}

export function HistoryControls({
  settings: s,
  only,
  setOnly,
  empty,
  disabled,
}: {
  settings: Settings;
  only: boolean;
  setOnly: (v: boolean) => void;
  empty: boolean;
  disabled: boolean;
}) {
  const [pending, setPending] = useState<number>();
  function apply(value: number) {
    setPending(undefined);
    s.change({ type: "limit", value });
  }
  return (
    <div className="mb-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-4">
          {[false, true].map((value) => (
            <button
              type="button"
              key={String(value)}
              className={
                BUTTON +
                " min-h-control " +
                (only === value
                  ? "text-ember underline underline-offset-8"
                  : "text-muted")
              }
              aria-pressed={only === value}
              onClick={() => setOnly(value)}
            >
              {value ? "Favourites" : "All"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-muted">
          Keep
          <select
            aria-label="History limit"
            className={FIELD + " w-auto! text-ink"}
            value={pending ?? s.limit}
            disabled={disabled || s.busy}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n !== 0 && (s.limit === 0 || n < s.limit)) setPending(n);
              else apply(n);
            }}
          >
            {[5, 10, 20, 50, 100, 200, 0].map((n) => (
              <option key={n} value={n}>
                {n ? n + " recent" : "Unlimited"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {pending !== undefined ? (
        <div className="mt-2">
          <p>
            After your next generation, only the newest {pending} unstarred
            items will remain. Favourites stay.
          </p>
          <div className="flex gap-4">
            <button
              className={BUTTON + " min-h-control text-ember"}
              disabled={disabled || s.busy}
              onClick={() => apply(pending)}
            >
              Apply limit
            </button>
            <button
              className={BUTTON + " min-h-control"}
              onClick={() => setPending(undefined)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-muted text-caption">
          {s.limit
            ? "Favourites don’t count toward the limit."
            : "Everything stays on this device until you delete it."}
        </p>
      )}
      {s.error && (
        <p role="alert" className="text-danger">
          {String(s.error)}
        </p>
      )}
      {only && empty && (
        <p className="mt-4 text-muted">Star an item in All to keep it here.</p>
      )}
    </div>
  );
}
