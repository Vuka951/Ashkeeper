import CodeSession from "./CodeSession";
import { readProfile } from "../../lib/utils/inference";
import { useMemo, useState } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import {
  referenceExcerpt,
  codeLines,
  locateLine,
  lineWindow,
  type Source,
} from "../../lib/utils/codeSource";
import Sheet from "../shared/Sheet";

export default function CodeWorkshop({
  files,
  model,
  initialGoal,
  close,
}: {
  files: Source[];
  model?: string;
  initialGoal: string;
  close: () => void;
}) {
  const [goal, change] = useState(initialGoal);
  const budget = useMemo(
    () => (model && readProfile(model).runtime.context <= 2048 ? 1100 : 2400),
    [model],
  );
  const [index, select] = useState(0);
  const [refIndex, reference] = useState(-1);
  const [search, find] = useState(initialGoal);
  const file = files[index];
  const context = useMemo(
    () =>
      refIndex < 0
        ? undefined
        : referenceExcerpt(files[refIndex], search, budget),
    [files, refIndex, search, budget],
  );
  const sourceBudget = refIndex < 0 ? budget : Math.floor((2 * budget) / 3);
  const source = useMemo(() => codeLines(file), [file]);
  const [position, jump] = useState("");
  const focus = useMemo(
    () => (source.lines ? locateLine(source.lines, search) : 1),
    [source, search],
  );
  const rows = useMemo(
    () =>
      source.lines
        ? lineWindow(
            source.lines,
            position === "" ? focus : Number(position),
            sourceBudget,
          )
        : [],
    [source, focus, position, sourceBudget],
  );
  return (
    <Sheet
      wide
      title="Code workshop"
      description="Review a selected source without running it. The original stays on disk."
      close={close}
    >
      <div className="space-y-3 text-sm">
        <label className="block">
          Coding goal
          <textarea
            className={LABELED_FIELD}
            value={goal}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div className="grid gap-3 grid-cols-[minmax(0,1fr)_8rem]">
          <label>
            Source file
            <select
              className={LABELED_FIELD}
              value={index}
              onChange={(e) => {
                select(Number(e.target.value));
                reference(-1);
                jump("");
              }}
            >
              {files.map((f, i) => (
                <option key={i} value={i}>
                  {i + 1} · {f.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Focus line
            <input
              className={LABELED_FIELD}
              type="number"
              min={1}
              max={source.lines?.length}
              value={position}
              placeholder={String(focus)}
              onChange={(e) => jump(e.target.value)}
            />
          </label>
        </div>
        {(goal !== search || position) && (
          <button
            className={BUTTON + " text-ember min-h-control"}
            type="button"
            onClick={() => {
              find(goal);
              jump("");
            }}
          >
            Find lines for goal
          </button>
        )}
        {files.length > 1 && (
          <label className="block">
            Read-only reference
            <select
              className={LABELED_FIELD}
              value={refIndex}
              onChange={(event) => reference(Number(event.target.value))}
            >
              <option value={-1}>None</option>
              {files.map(
                (f, i) =>
                  i !== index && (
                    <option key={i} value={i}>
                      {i + 1} · {f.name}
                    </option>
                  ),
              )}
            </select>
          </label>
        )}
        {context && (
          <details>
            <summary className="cursor-pointer">
              Preview reference lines
            </summary>
            <pre
              className="max-h-40 overflow-auto rounded-lg bg-coal p-3 text-xs"
              tabIndex={0}
            >
              {context.lines}
            </pre>
          </details>
        )}
        {source.lines && rows.length ? (
          <>
            <p className="text-muted">
              Lines {rows[0][0]}–{rows.at(-1)![0]} of {source.lines.length} ·{" "}
              {source.eol === "\n" ? "LF" : "CRLF"}
            </p>
            <pre
              className="max-h-52 overflow-auto rounded-lg bg-coal p-3 text-xs"
              tabIndex={0}
              aria-label="Source lines"
            >
              {rows.map(([n, s]) => n + " | " + s).join("\n")}
            </pre>
            {refIndex >= 0 && !context ? (
              <p role="alert">
                This reference does not fit. Choose a smaller file or None.
              </p>
            ) : !model ? (
              <p>Choose an installed chat model to plan changes.</p>
            ) : !goal.trim() || goal.length > 600 ? (
              <p>Describe the change in 1–600 characters.</p>
            ) : (
              <CodeSession
                key={JSON.stringify([
                  index,
                  refIndex,
                  position,
                  goal,
                  search,
                  model,
                ])}
                model={model}
                file={file}
                brief={{
                  goal: goal.trim(),
                  name: file.name,
                  source: rows,
                  readOnlyReference: context,
                }}
              />
            )}
          </>
        ) : (
          <p role="alert">
            {source.error ?? "Choose an existing line that fits the excerpt."}
          </p>
        )}
      </div>
    </Sheet>
  );
}
