import { useMemo } from "react";
import { visibleCharacters } from "../../lib/utils/patchChecks";
import { commonValues } from "../../lib/utils/dataAnalysis";
import type { DataRow } from "../../lib/utils/dataTable";

export default function TableChart({
  rows,
  column,
}: {
  rows: DataRow[];
  column: number;
}) {
  const counts = useMemo(() => commonValues(rows, column), [rows, column]);
  if (!counts.length) return null;
  return (
    <details>
      <summary className="cursor-pointer">
        Most frequent values · up to eight
      </summary>
      <ul>
        {counts.map(([label, count]) => (
          <li
            key={label}
            className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 my-2"
          >
            <span className="break-all">
              {visibleCharacters(label.slice(0, 120))}
              {label.length > 120 ? "…" : ""}
            </span>
            <span className="block bg-hover">
              <span
                className="block h-2 bg-ember"
                style={{ width: (100 * count) / rows.length + "%" }}
              />
            </span>
            <span>
              {count} of {rows.length}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
