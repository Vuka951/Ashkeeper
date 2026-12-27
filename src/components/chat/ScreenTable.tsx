import TableExport from "./TableExport";
import { useState } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { screenTable, tableText } from "../../lib/utils/screenTable";

export default function ScreenTable({
  text,
  attach,
}: {
  text: string;
  attach: (text: string) => void;
}) {
  const [active, toggle] = useState(false);
  const [original] = useState(() => screenTable(text));
  const [rows, change] = useState(original);
  const [index, edit] = useState(0);
  if (!rows || !original) return null;
  const width = rows[0].length;
  const idx = Math.floor(index / width),
    column = index % width;
  function update(value: string) {
    change((rows) =>
      rows?.map((cells, r) =>
        r === idx
          ? cells.map((cell, c) => (c === column ? value : cell))
          : cells,
      ),
    );
  }
  const dirty = rows.some((cells, r) =>
    cells.some((cell, c) => original[r][c] !== cell),
  );
  const tsv = tableText(rows);
  const button = BUTTON + " min-h-control text-ember";
  return (
    <section aria-label="Recognized table">
      <button
        type="button"
        className={button}
        aria-expanded={active}
        onClick={() => toggle(!active)}
      >
        {active ? "Hide table" : "Review as table"}
      </button>
      {active && (
        <>
          <p className="text-muted">
            Check the detected columns against the screenshot. Recognition can
            split or combine values.
          </p>
          <div
            tabIndex={0}
            role="region"
            aria-label="Scroll table"
            className="max-h-56 overflow-auto focus-visible:outline-2 focus-visible:outline-ember"
          >
            <table className="text-left w-full">
              <caption>
                {rows.length} rows · {rows[0].length} columns
              </caption>
              <thead>
                <tr>
                  <th scope="col">Row</th>
                  {rows[0].map((_, c) => (
                    <th key={c} scope="col" className="px-2">
                      Column {c + 1}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, r) => (
                  <tr key={r} className="border-t border-line">
                    <th scope="row">{r + 1}</th>
                    {row.map((cell, c) => (
                      <td
                        key={c}
                        aria-current={
                          idx === r && column === c ? "true" : undefined
                        }
                        className={
                          "px-2 py-1 whitespace-nowrap " +
                          (idx === r && column === c
                            ? "bg-hover text-ember"
                            : "")
                        }
                      >
                        {cell || "—"}
                        {cell !== original[r][c] && (
                          <span className="text-muted"> (edited)</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 mt-2 sm:grid-cols-2">
            <label className="block min-w-0">
              Cell to correct
              <select
                className={LABELED_FIELD}
                value={index}
                onChange={(e) => edit(Number(e.target.value))}
              >
                {original.flatMap((cells, r) =>
                  cells.map((cell, c) => (
                    <option key={r * width + c} value={r * width + c}>
                      {r + 1}, {c + 1} · {cell.slice(0, 40)}
                    </option>
                  )),
                )}
              </select>
            </label>
            <label className="block min-w-0">
              Cell text
              <input
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                type="text"
                className={LABELED_FIELD}
                value={rows[idx][column]}
                maxLength={300}
                onChange={(e) => update(e.target.value)}
              />
            </label>
          </div>
          {dirty && (
            <div className="flex flex-wrap gap-x-3 items-center">
              <button
                className={button}
                type="button"
                onClick={() => update(original[idx][column])}
                disabled={rows[idx][column] === original[idx][column]}
              >
                Restore cell
              </button>
              <button
                className={button}
                type="button"
                onClick={() => change(original)}
              >
                Reset table
              </button>
              <span role="status">
                Edits affect only this table. Changing the selected lines clears
                them.
              </span>
            </div>
          )}
          <TableExport key={tsv} text={tsv} attach={attach} />
        </>
      )}
    </section>
  );
}
