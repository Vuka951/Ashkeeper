import { useId } from "react";
import { X } from "lucide-react";
import { actions, kinds, type Plan } from "../../lib/utils/plan";
import type { Cinder } from "../../lib/types/chat";
import { LABELED_FIELD, ICON } from "../../lib/constants/styles";

type Step = Cinder | Plan;
export default function StepEditor({
  index,
  step,
  choices,
  allowFiles,
  onChange,
  remove,
}: {
  index: number;
  step: Step;
  choices: Cinder[];
  allowFiles: boolean;
  onChange: (step: Step) => void;
  remove?: () => void;
}) {
  const id = useId();
  const options = [...choices];
  let selected: string;
  if ("kind" in step) selected = step.kind;
  else {
    let i = options.findIndex(
      (c) => c.name === step.name && c.instruction === step.instruction,
    );
    if (i === -1) i = options.push(step) - 1;
    selected = String(i);
  }
  return (
    <div className="space-y-3">
      <div>
        <div className="relative flex items-center justify-between">
          <label htmlFor={id}>Step {index + 1}</label>
          {remove && (
            <button
              type="button"
              className={ICON + " absolute right-0 -bottom-1"}
              aria-label={"Remove step " + (index + 1)}
              title="Remove step"
              onClick={remove}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <select
          id={id}
          className={LABELED_FIELD}
          value={selected}
          onChange={(event) => {
            const value = event.target.value;
            if (value === "append")
              onChange({ kind: value, value: "", text: "" });
            else if (value === "create" || value === "find")
              onChange({ kind: value, value: "" });
            else onChange(options[Number(value)]);
          }}
        >
          {!!options.length && (
            <optgroup label="Cinders">
              {options.map((c, i) => (
                <option value={i} key={i}>
                  {c.name}
                  {i >= choices.length ? " (saved copy)" : ""}
                </option>
              ))}
            </optgroup>
          )}
          {allowFiles && (
            <optgroup label="File actions">
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {actions[k]}
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      {"kind" in step ? (
        <>
          <label className="block text-sm">
            {step.kind === "find"
              ? "Filename contains"
              : step.kind === "create"
                ? "New folder name"
                : "Existing note in this folder"}
            <input
              className={LABELED_FIELD}
              value={step.value}
              maxLength={80}
              placeholder={
                step.kind === "append"
                  ? "Journal.md"
                  : step.kind === "create"
                    ? "Trip"
                    : "invoice"
              }
              onChange={(e) => onChange({ ...step, value: e.target.value })}
            />
          </label>
          {step.kind === "append" && (
            <label className="block text-sm">
              Text to add at the end
              <textarea
                maxLength={500}
                className={LABELED_FIELD}
                placeholder="Today I finished {input}"
                value={step.text}
                onChange={(e) => onChange({ ...step, text: e.target.value })}
              />
            </label>
          )}
        </>
      ) : (
        <details className="text-caption text-muted wrap-anywhere">
          <summary className="cursor-pointer">Cinder instructions</summary>
          <p className="mt-1">{step.instruction}</p>
        </details>
      )}
    </div>
  );
}
