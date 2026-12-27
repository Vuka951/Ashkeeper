import { useMemo, useState } from "react";
import type { Attachment } from "../../lib/types/chat";
import { readTable, type DataTable } from "../../lib/utils/dataTable";
import { visibleCharacters } from "../../lib/utils/patchChecks";
import { BUTTON } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
export default function TableReview({
  file,
  close,
}: {
  file: Attachment;
  close: () => void;
}) {
  const separator = /\.tsv$/i.test(file.name) ? "\t" : ",";
  const result = useMemo(() => {
    try {
      return { data: readTable(file.text, separator) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [file, separator]);
  return (
    <Sheet
      title="Explore table"
      description="Read and compare local records. The first record supplies headings. Blank lines outside quotes are skipped."
      close={close}
      wide
    >
      {result.error && <p role="alert">{result.error}</p>}
      {result.data && <Grid table={result.data} />}
    </Sheet>
  );
}
function Grid({ table }: { table: DataTable }) {
  const { headers, rows } = table;
  const [start, jump] = useState(0);
  const page = rows.slice(start, start + 20);
  return (
    <div className="space-y-3 text-sm">
      <p role="status">
        {rows.length} records · {headers.length} columns
      </p>
      <div
        role="region"
        aria-label="Table records"
        tabIndex={0}
        className="max-h-80 overflow-auto"
      >
        <table className="text-left text-caption">
          <thead className="sticky top-0 bg-raised">
            <tr>
              <th scope="col">Record</th>
              {headers.map((value, i) => (
                <th key={i} scope="col" className="p-2 max-w-64 break-words">
                  {visibleCharacters(value) || "Column " + (i + 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {page.map((row) => (
              <tr key={row.record} className="border-t border-line">
                <th scope="row">{row.record}</th>
                {row.cells.map((cell, i) => (
                  <td
                    key={i}
                    className="p-2 max-w-64 break-words whitespace-pre-wrap"
                  >
                    {visibleCharacters(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between">
        <button
          className={BUTTON + " min-h-control"}
          type="button"
          onClick={() => jump(start - 20)}
          disabled={start === 0}
        >
          Previous
        </button>
        <span>
          {page.length ? start + 1 : 0}–{start + page.length} of {rows.length}
        </span>
        <button
          className={BUTTON + " min-h-control"}
          type="button"
          onClick={() => jump(start + 20)}
          disabled={start + 20 >= rows.length}
        >
          Next
        </button>
      </div>
    </div>
  );
}
