import { useState } from "react";
import { visibleCharacters } from "../../lib/utils/patchChecks";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";
export default function TableColumns({
  headers,
  block,
  current,
  apply,
}: {
  headers: string[];
  block: (state: boolean) => void;
  current: ReadonlySet<number>;
  apply: (columns: Set<number>) => void;
}) {
  const [pending, change] = useState(current);
  function set(next: ReadonlySet<number>) {
    if (next.size === current.size && [...next].every((i) => current.has(i)))
      next = current;
    change(next);
    block(next !== current);
  }
  return (
    <details className="mb-3 text-sm">
      <summary className="cursor-pointer">
        Choose columns · {current.size} of {headers.length} included
      </summary>
      <p>
        Applying columns resets search, sort and filters. Only included columns
        are searched.
      </p>
      <div className="max-h-48 overflow-auto">
        {headers.map((value, i) => (
          <label
            key={i}
            className="flex items-center min-h-control gap-2 break-all"
          >
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={pending.has(i)}
              onChange={(event) => {
                const next = new Set(pending);
                if (event.target.checked) next.add(i);
                else next.delete(i);
                set(next);
              }}
            />
            {i + 1} · {visibleCharacters(value.slice(0, 128))}
            {value.length > 128 ? "…" : ""}
          </label>
        ))}
      </div>
      <div className="flex gap-3 flex-wrap items-center">
        <button
          type="button"
          className={BUTTON + " min-h-control"}
          onClick={() => set(new Set())}
        >
          Clear all
        </button>
        <button
          type="button"
          className={BUTTON + " min-h-control"}
          onClick={() => set(new Set(headers.keys()))}
        >
          Select all
        </button>
        <button
          type="button"
          className={ACTION}
          disabled={!pending.size || current === pending}
          onClick={() => {
            const chosen = new Set(pending);
            apply(chosen);
            change(chosen);
            block(false);
          }}
        >
          Apply columns
        </button>
      </div>
      {pending !== current && (
        <>
          <p role="status">Apply your selection to update the table.</p>
          <button
            type="button"
            className={BUTTON + " min-h-control"}
            onClick={() => set(current)}
          >
            Discard column changes
          </button>
        </>
      )}
    </details>
  );
}
