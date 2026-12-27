import CodeCriteria from "./CodeCriteria";
import { original, revise, type Copies } from "../../lib/utils/codeRevisions";
import { step } from "../../lib/utils/editHistory";
import CodeSyntax from "./CodeSyntax";
import CodeReview from "./CodeReview";
import CodeExport from "./CodeExport";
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
  const [rules, setRules] = useState(() => files.map(() => ""));
  const [versions, keep] = useState(() => files.map(original));
  const history = versions[index];
  const { source: file, number, previous } = history.present;
  const [position, jump] = useState("");
  const [manual, toggle] = useState(false);
  function update(next: Copies) {
    toggle(false);
    jump("");
    keep(versions.map((old, i) => (i === index ? next : old)));
  }
  const context = useMemo(
    () =>
      refIndex < 0
        ? undefined
        : referenceExcerpt(versions[refIndex].present.source, search, budget),
    [versions, refIndex, search, budget],
  );
  const sourceBudget = refIndex < 0 ? budget : Math.floor((2 * budget) / 3);
  const source = useMemo(() => codeLines(file), [file]);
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
  const target = position === "" ? focus : Number(position);
  const anchor = useMemo(() => {
    const before = source.lines?.[target - 1] ?? "";
    return [{ line: target, before, after: before }];
  }, [target, source]);
  return (
    <Sheet
      wide
      title="Code workshop"
      description="Changes stay in this workshop until it closes. Save a ZIP to keep a copy. Nothing runs or overwrites the original."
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
                toggle(false);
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
        {(number > 0 || history.future.length > 0) && (
          <>
            <div className="flex items-center flex-wrap gap-3">
              <span role="status">
                {number === 0 ? "Original" : "Working copy " + number}
              </span>
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                disabled={!history.past.length}
                onClick={() => update(step(history, false))}
              >
                Undo change
              </button>
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                disabled={!history.future.length}
                onClick={() => update(step(history, true))}
              >
                Redo change
              </button>
              {number > 0 && (
                <button
                  type="button"
                  className={BUTTON + " min-h-control"}
                  onClick={() => update(original(files[index]))}
                >
                  Discard revisions
                </button>
              )}
            </div>
            {previous && (
              <details>
                <summary className="cursor-pointer">
                  Export working copy {number}
                </summary>
                <CodeExport
                  file={previous.file}
                  edits={previous.edits}
                  proof={previous.proof}
                  disabled={false}
                />
              </details>
            )}
          </>
        )}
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
            <CodeSyntax file={file} />
            <CodeCriteria
              filename={file.name}
              reference={context?.lines}
              value={rules[index]}
              change={(value) =>
                setRules(rules.map((old, i) => (index === i ? value : old)))
              }
            />
            <button
              type="button"
              className={BUTTON + " text-ember min-h-control"}
              aria-pressed={manual}
              onClick={() => toggle(!manual)}
            >
              {manual
                ? "Discard manual draft"
                : "Edit line " + target + " manually"}
            </button>
            {manual ? (
              <CodeReview
                criteria={rules[index]}
                key={[index, number, target].join("-")}
                manual
                initial={anchor}
                assessment=""
                pending={false}
                file={file}
                accept={(text, edits, proof) =>
                  update(revise(history, text, edits, proof))
                }
              />
            ) : refIndex >= 0 && !context ? (
              <p role="alert">
                This reference does not fit. Choose a smaller file or None.
              </p>
            ) : !model ? (
              <p>Choose an installed chat model to plan changes.</p>
            ) : !goal.trim() || goal.length > 600 ? (
              <p>Describe the change in 1–600 characters.</p>
            ) : (
              <CodeSession
                criteria={rules[index]}
                key={JSON.stringify([
                  index,
                  number,
                  refIndex,
                  position,
                  goal,
                  search,
                  model,
                ])}
                model={model}
                file={file}
                accept={(text, edits, proof) =>
                  update(revise(history, text, edits, proof))
                }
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
