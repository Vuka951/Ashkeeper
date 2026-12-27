import { useMutation } from "@tanstack/react-query";
import { exportFile } from "../../lib/utils/export";
import type { Attachment } from "../../lib/types/chat";
import type { DataRow } from "../../lib/utils/dataTable";
import { ACTION, BUTTON } from "../../lib/constants/styles";
export default function TableSave({
  headers,
  rows,
  attach,
}: {
  headers: string[];
  rows: DataRow[];
  attach: (copy: Attachment) => void;
}) {
  const content = () => JSON.stringify({ headers, rows }, null, 2);
  const save = useMutation({
    gcTime: 0,
    mutationFn: async (current: DataRow[]) =>
      exportFile("json", JSON.stringify({ headers, rows: current }, null, 2)),
  });
  if (!rows.length) return null;
  return (
    <>
      <p>
        Includes all {rows.length} matching records across all pages, their
        record numbers and {headers.length} columns. Closing keeps the original
        attachment unless you replace it.
      </p>
      <div className="flex items-center flex-wrap gap-3">
        <button
          className={ACTION}
          disabled={save.isPending}
          type="button"
          onClick={() => save.mutate(rows)}
        >
          Save matches as JSON
        </button>
        <button
          className={BUTTON + " text-ember min-h-control"}
          type="button"
          disabled={save.isPending}
          onClick={() =>
            attach({
              name: "Filtered records.json",
              text: content(),
              coverage:
                "Filtered table. This question uses up to four excerpts.",
            })
          }
        >
          Replace attachment with matches
        </button>
      </div>
      {save.variables === rows && save.error && (
        <p role="alert">{String(save.error)}</p>
      )}
      {save.variables === rows && save.isSuccess && (
        <p role="status">{save.data ? "Saved records." : "Save cancelled."}</p>
      )}
    </>
  );
}
