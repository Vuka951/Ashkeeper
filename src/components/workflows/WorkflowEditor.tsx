import { useState } from "react";
import { Plus, X } from "lucide-react";
import type { Cinder, Workflow } from "../../lib/types/chat";
import {
  ACTION,
  LABELED_FIELD,
  BUTTON,
  ICON,
} from "../../lib/constants/styles";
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
  const [steps, setSteps] = useState(initial.steps);
  const [deleting, setDeleting] = useState(false);
  const duplicate = existing.some(
    (f) =>
      f.id !== initial.id && f.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const canSave = !pending && !!name.trim() && !duplicate;
  if (deleting)
    return (
      <div>
        <p>Delete "{initial.name}"? Your Cinders will stay in the library.</p>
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
      className="space-y-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave)
          save({
            id: initial.id || crypto.randomUUID(),
            name: name.trim(),
            steps: steps.map(({ name, instruction }) => ({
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
          placeholder="Review and explain"
          maxLength={48}
        />
      </label>
      {duplicate && (
        <p role="alert" className="text-danger">
          Choose a different name.
        </p>
      )}
      {steps.map((step, i) => {
        const options = [...choices];
        let index = options.findIndex(
          (c) => c.name === step.name && c.instruction === step.instruction,
        );
        if (index === -1) index = options.push(step) - 1;
        return (
          <div key={i}>
            <div className="flex items-end gap-2">
              <label className="min-w-0 flex-1">
                Step {i + 1}
                <select
                  aria-label={"Step " + (i + 1)}
                  className={LABELED_FIELD}
                  value={index}
                  onChange={(e) =>
                    setSteps(
                      steps.map((c, j) =>
                        i === j ? options[Number(e.target.value)] : c,
                      ),
                    )
                  }
                >
                  {options.map((c, j) => (
                    <option value={j} key={j}>
                      {c.name}
                      {j >= choices.length ? " (saved copy)" : ""}
                    </option>
                  ))}
                </select>
              </label>
              {steps.length > 2 && (
                <button
                  type="button"
                  className={ICON}
                  title="Remove step"
                  aria-label={"Remove step " + (i + 1)}
                  onClick={() => setSteps(steps.filter((_, j) => i !== j))}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            <p className="mt-1.5 text-caption text-muted wrap-anywhere">
              {step.instruction}
            </p>
          </div>
        );
      })}
      {steps.length < 5 && (
        <button
          className={BUTTON + " min-h-control text-ember"}
          type="button"
          onClick={() => setSteps([...steps, choices[0]])}
        >
          <Plus size={16} />
          Add step
        </button>
      )}
      <div className="flex justify-end gap-5">
        {initial.id && (
          <button
            type="button"
            className={BUTTON + " mr-auto text-danger"}
            onClick={() => setDeleting(true)}
          >
            Delete
          </button>
        )}
        <button type="button" className={BUTTON} onClick={back}>
          Back
        </button>
        <button className={ACTION} disabled={!canSave}>
          Save Bonfire
        </button>
      </div>
    </form>
  );
}
