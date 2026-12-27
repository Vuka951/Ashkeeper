import { useState } from "react";
import { BUTTON } from "../../lib/constants/styles";
import { screenTable } from "../../lib/utils/screenTable";

export default function ScreenTable({ text }: { text: string }) {
  const [active, toggle] = useState(false);
  const [rows] = useState(() => screenTable(text));
  if (!rows) return null;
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
                      <td key={c} className="px-2 py-1 whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
