import { useState } from "react";
import { Plus } from "lucide-react";
import type { Cinder, Workflow } from "../../lib/types/chat";
import {
  blank,
  defaults,
  expand,
  ready,
  type Plan,
} from "../../lib/utils/plan";
import { ACTION, LABELED_FIELD, BUTTON } from "../../lib/constants/styles";
import StepEditor from "./StepEditor";

export default function WorkflowEditor({
  initial,
  choices,
  existing,
  save,
  remove,
  back,
  pending,
}: {
  initial: Workflow;
  choices: Cinder[];
  existing: Workflow[];
  save: (flow: Workflow) => void;
  remove: () => void;
  back: () => void;
  pending: boolean;
}) {
  const [name, setName] = useState(initial.name);

  const [steps, setSteps] = useState<(Cinder | Plan)[]>([
    ...initial.steps,
    ...(initial.files ?? []),
  ]);
  const files = steps.filter((s): s is Plan => "kind" in s);
  const cinders = steps.filter((s): s is Cinder => !("kind" in s));
  const fileOnly = !cinders.length;
  const valid = !files.length || ready(expand(files, "sample"), defaults);
  const complete = fileOnly || steps.length >= 2;
  // Switching collections keeps the original chat shortcut or Cinder sequence intact.
  const copy = Boolean(initial.id) && fileOnly !== (initial.steps.length === 0);
  const [deleting, setDeleting] = useState(false);
  const duplicate = existing.some(
    (f) =>
      (copy || f.id !== initial.id) &&
      f.name.toLowerCase() === name.trim().toLowerCase(),
  );

  const canSave = !pending && !!name.trim() && !duplicate && valid && complete;
  if (deleting)
    return (
      <div>
        <p>
          Delete "{initial.name}"? Your files and Cinders will stay in place.
        </p>
        <div className="mt-5 flex justify-end gap-4">
          <button className={BUTTON} onClick={() => setDeleting(false)}>
            Keep
          </button>
          <button
            className={ACTION + " bg-danger!"}
            disabled={pending}
            onClick={remove}
          >
            Delete Bonfire
          </button>
        </div>
      </div>
    );
  return (
    <form
      className="space-y-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave)
          save({
            id: !copy && initial.id ? initial.id : crypto.randomUUID(),
            name: name.trim(),
            ...(files.length ? { files } : {}),
            steps: cinders.map(({ name, instruction }) => ({
              name,
              instruction,
            })),
          });
      }}
    >
      <label className="block">
        Name
        <input
          className={LABELED_FIELD}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={fileOnly ? "Plan a trip" : "Review and explain"}
          maxLength={60}
        />
      </label>
      {copy && (
        <p className="text-caption text-muted">
          Give this version a new name to keep the original Bonfire.
        </p>
      )}
      {duplicate &&
        (!copy || initial.name.toLowerCase() !== name.trim().toLowerCase()) && (
          <p role="alert" className="text-danger">
            Choose a different name.
          </p>
        )}
      {steps.map((step, i) => (
        <StepEditor
          key={i}
          index={i}
          step={step}
          choices={i <= cinders.length ? choices : []}
          allowFiles={i >= cinders.length - 1}
          onChange={(next) =>
            setSteps(steps.map((s, j) => (i === j ? next : s)))
          }
          remove={
            steps.length > 1
              ? () => setSteps(steps.filter((_, j) => i !== j))
              : undefined
          }
        />
      ))}
      {!!files.length && (
        <p className="text-caption text-muted">
          Use <code>{"{input}"}</code> for{" "}
          {fileOnly
            ? "a value you supply at run time."
            : "the last Cinder’s answer. Review it before running file steps."}
        </p>
      )}
      {!valid && files.every((s) => s.value) && (
        <p role="alert" className="text-danger">
          Use one name without a path. Notes need a .txt or .md filename and up
          to 500 characters of text.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {steps.length < 5 && (
          <button
            className={BUTTON + " min-h-control text-ember"}
            type="button"
            onClick={() =>
              setSteps([...steps, files.length ? blank() : choices[0]])
            }
          >
            <Plus size={16} /> Add step
          </button>
        )}
        <span className="flex-1" />
        {initial.id && !copy && (
          <button
            type="button"
            className={BUTTON + " text-danger"}
            onClick={() => setDeleting(true)}
          >
            Delete
          </button>
        )}
        <button type="button" className={BUTTON} onClick={back}>
          Back
        </button>
        <button className={ACTION} disabled={!canSave}>
          {copy ? "Save a copy" : "Save Bonfire"}
        </button>
      </div>
      {!complete && (
        <p className="text-caption text-muted">
          Add a second step to follow this Cinder.
        </p>
      )}
    </form>
  );
}
