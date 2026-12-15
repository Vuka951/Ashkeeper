import { useId } from "react";
import { X } from "lucide-react";
import { actions, kinds, type Plan } from "../../lib/utils/plan";
import { LABELED_FIELD, ICON } from "../../lib/constants/styles";
export default function StepEditor({
  step,
  index,
  onChange,
  remove,
}: {
  step: Plan;
  index: number;
  onChange: (step: Plan) => void;
  remove?: () => void;
}) {
  const id = useId();
  return (
    <div className="mb-2 space-y-4 border-b border-edge pb-4">
      <div>
        <div className="flex items-center justify-between text-sm">
          <label htmlFor={id}>Action {index + 1}</label>
          {remove && (
            <button
              type="button"
              aria-label={"Remove step " + (index + 1)}
              title="Remove step"
              onClick={remove}
              className={ICON}
            >
              <X size={16} />
            </button>
          )}
        </div>
        <select
          id={id}
          className={LABELED_FIELD}
          value={step.kind}
          onChange={(event) => {
            const kind = event.target.value as Plan["kind"];
            onChange(
              kind === "append"
                ? { kind, value: "", text: "" }
                : { kind, value: "" },
            );
          }}
        >
          {kinds.map((k) => (
            <option key={k} value={k}>
              {actions[k]}
            </option>
          ))}
        </select>
      </div>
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
    </div>
  );
}
