import { useState } from "react";
import { Copy } from "lucide-react";
import { ACTION, BUTTON, CHECKBOX } from "../../lib/constants/styles";

export default function CopySelection({
  names,
  suggested,
  choose,
}: {
  names: string[];
  suggested: string[];
  choose: (files: string[]) => void;
}) {
  const [selected, setSelected] = useState(suggested);
  return (
    <section className="mb-3 rounded-xl border border-edge bg-raised p-4 text-sm">
      <h3 className="flex items-center gap-2 font-medium">
        <Copy size={16} className="text-ember" />
        Which files should I copy?
      </h3>
      <p className="my-2 text-caption text-muted">
        Choose up to 10 originals. Copies stay beside them with new names.
      </p>
      <div className="max-h-40 space-y-1 overflow-y-auto">
        {names.map((name) => (
          <label
            key={name}
            className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-1.5 hover:bg-hover"
          >
            <input
              type="checkbox"
              className={CHECKBOX + " mt-0.5"}
              checked={selected.includes(name)}
              disabled={selected.length >= 10 && !selected.includes(name)}
              onChange={(e) =>
                setSelected(
                  e.target.checked
                    ? [...selected, name]
                    : selected.filter((n) => n !== name),
                )
              }
            />
            <bdi className="wrap-anywhere">{name}</bdi>
          </label>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-4">
        <button className={BUTTON} onClick={() => choose([])}>
          Cancel
        </button>
        <button
          className={ACTION}
          disabled={!selected.length}
          onClick={() => choose(selected)}
        >
          Review copies ({selected.length})
        </button>
      </div>
    </section>
  );
}
