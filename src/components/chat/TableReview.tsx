import TableCell from "./TableCell";
import TableSave from "./TableSave";
import TableColumns from "./TableColumns";
import TableChart from "./TableChart";
import {
  between,
  inspectColumn,
  orderRecords,
  profileColumn,
} from "../../lib/utils/dataAnalysis";
import { useMemo, useState } from "react";
import type { Attachment } from "../../lib/types/chat";
import {
  projectTable,
  filterRecords,
  detectSeparator,
  readTable,
  type DataTable,
} from "../../lib/utils/dataTable";
import { visibleCharacters } from "../../lib/utils/patchChecks";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
export default function TableReview({
  file,
  attach,
  close,
}: {
  file: Attachment;
  attach: (copy: Attachment) => void;
  close: () => void;
}) {
  const [separator, choose] = useState(() =>
    detectSeparator(file.text, file.name),
  );
  const result = useMemo(() => {
    try {
      if (!separator)
        return {
          error:
            "Multiple field separators are possible. Choose one to review the records.",
        };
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
      <label className="block text-sm mb-3">
        Field separator
        <select
          className={LABELED_FIELD}
          value={separator}
          onChange={(e) => choose(e.target.value)}
        >
          {!separator && <option value="">Choose a separator</option>}
          <option value=",">Comma</option>
          <option value=";">Semicolon</option>
          <option value={"\t"}>Tab</option>
          <option value="|">Vertical bar</option>
        </select>
      </label>
      <p className="text-sm text-muted">
        Changing the separator resets filters and includes every column again.
      </p>
      {result.error && <p role="alert">{result.error}</p>}
      {result.data && (
        <View attach={attach} key={separator} table={result.data} />
      )}
    </Sheet>
  );
}
type ViewProps = { table: DataTable; attach: (copy: Attachment) => void };
function View({ table, attach }: ViewProps) {
  const [pending, block] = useState(false);
  const [current, apply] = useState(() => new Set(table.headers.keys()));
  const selected = useMemo(
    () => projectTable(table, current),
    [table, current],
  );
  return (
    <>
      <TableColumns
        block={block}
        current={current}
        apply={apply}
        headers={table.headers}
      />
      <Grid
        pending={pending}
        attach={attach}
        key={[...current].join()}
        table={selected}
      />
    </>
  );
}
function Grid({ table, attach, pending }: ViewProps & { pending: boolean }) {
  const { headers } = table;
  const [query, find] = useState("");
  const [column, focus] = useState(-1);
  const [order, sort] = useState("");
  const [mode, show] = useState("");
  const filtered = useMemo(
    () => filterRecords(table.rows, query, column),
    [table, query, column],
  );
  const [minimum, lower] = useState("");
  const [maximum, upper] = useState("");
  const { matches, error } = useMemo(
    () => between(filtered, column, minimum, maximum),
    [filtered, column, minimum, maximum],
  );
  const rows = useMemo(
    () => orderRecords(inspectColumn(matches, column, mode), column, order),
    [matches, column, order, mode],
  );
  const stats = useMemo(
    () => (column < 0 ? undefined : profileColumn(rows, column)),
    [rows, column],
  );
  const [start, jump] = useState(0);
  const page = rows.slice(start, start + 20);
  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <label>
          Find records
          <input
            type="search"
            maxLength={200}
            className={LABELED_FIELD}
            value={query}
            onChange={(e) => {
              find(e.target.value);
              jump(0);
            }}
          />
        </label>
        <label>
          Column
          <select
            className={LABELED_FIELD}
            value={column}
            onChange={(e) => {
              focus(Number(e.target.value));
              sort("");
              show("");
              lower("");
              upper("");
              jump(0);
            }}
          >
            <option value={-1}>All columns</option>
            {headers.map((value, i) => (
              <option key={i} value={i}>
                {i + 1} · {visibleCharacters(value.slice(0, 80))}
              </option>
            ))}
          </select>
        </label>
      </div>
      {column >= 0 && (
        <label className="block">
          Sort records
          <select
            className={LABELED_FIELD}
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              jump(0);
            }}
          >
            <option value="">Original order</option>
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </label>
      )}
      {column >= 0 && (
        <label className="block">
          Show values
          <select
            className={LABELED_FIELD}
            value={mode}
            onChange={(e) => {
              show(e.target.value);
              jump(0);
            }}
          >
            <option value="">All matches</option>
            <option value="repeat">Repeated nonblank values</option>
            <option value="blank">Blanks</option>
            <option value="number">Plain decimals</option>
            <option value="text">Other nonblank values</option>
          </select>
        </label>
      )}
      {column >= 0 && (
        <details>
          <summary className="cursor-pointer">
            Numeric range{minimum || maximum ? " · active" : ""}
          </summary>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              Minimum
              <input
                className={LABELED_FIELD}
                value={minimum}
                maxLength={35}
                inputMode="decimal"
                onChange={(e) => {
                  lower(e.target.value);
                  jump(0);
                }}
              />
            </label>
            <label>
              Maximum
              <input
                className={LABELED_FIELD}
                value={maximum}
                maxLength={35}
                inputMode="decimal"
                onChange={(e) => {
                  upper(e.target.value);
                  jump(0);
                }}
              />
            </label>
          </div>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {stats && (
        <div className="break-words">
          <p>
            {stats.distinct} distinct nonblank values · {stats.blank} blank ·{" "}
            {stats.numbers} plain decimals
          </p>
          {!!stats.numbers && (
            <p>
              Numeric cells only · Sum {stats.total} · Mean{" "}
              {stats.rounded ? "≈ " : ""}
              {stats.mean} · Range {stats.low} to {stats.high}
            </p>
          )}
        </div>
      )}
      {column >= 0 && <TableChart rows={rows} column={column} />}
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
                  <TableCell value={value || "Column " + (i + 1)} />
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
                    <TableCell value={cell} />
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
      {!pending && <TableSave headers={headers} rows={rows} attach={attach} />}
    </div>
  );
}
