import { LABELED_FIELD } from "../../lib/constants/styles";
import type { Criterion } from "../../lib/utils/codeCriteria";

export function CriteriaResults({ items }: { items: Criterion[] }) {
  if (!items.length) return null;
  return (
    <ul aria-label="Acceptance results" aria-live="polite">
      {items.map(({ rule, error }, index) => (
        <li
          className={"wrap-anywhere " + (error ? "text-danger" : "")}
          key={index}
        >
          {error ?? "Passed"} · <code>{rule}</code>
        </li>
      ))}
    </ul>
  );
}
export default function CodeCriteria({
  value,
  change,
}: {
  value: string;
  change: (input: string) => void;
}) {
  return (
    <details>
      <summary className="cursor-pointer">
        Acceptance checks{value.trim() ? " · active" : " (optional)"}
      </summary>
      <p className="text-muted mt-2">
        Check the entire revision before saving. Use one case-sensitive rule per
        line. Start with + to require text or - to exclude it. These checks stay
        local to this file.
      </p>
      <label className="block mt-2">
        Requirements for revised code
        <textarea
          value={value}
          onChange={(event) => change(event.target.value)}
          className={LABELED_FIELD + " font-mono"}
          placeholder={"+ return a + b;\n- return a - b;"}
          maxLength={1200}
          spellCheck={false}
        />
      </label>
    </details>
  );
}
