import CodeSession from "./CodeSession";
import { readProfile } from "../../lib/utils/inference";
import { useMemo, useState } from "react";
import { LABELED_FIELD } from "../../lib/constants/styles";
import {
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
  const file = files[index];
  const source = useMemo(() => codeLines(file), [file]);
  const [position, jump] = useState("");
  const focus = useMemo(
    () => (source.lines ? locateLine(source.lines, initialGoal) : 1),
    [source, initialGoal],
  );
  const rows = useMemo(
    () =>
      source.lines
        ? lineWindow(
            source.lines,
            position === "" ? focus : Number(position),
            budget,
          )
        : [],
    [source, focus, position, budget],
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
            {!model ? (
              <p>Choose an installed chat model to plan changes.</p>
            ) : !goal.trim() || goal.length > 600 ? (
              <p>Describe the change in 1–600 characters.</p>
            ) : (
              <CodeSession
                key={JSON.stringify([index, position, goal, model])}
                model={model}
                file={file}
                brief={{ goal: goal.trim(), name: file.name, source: rows }}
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
