import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { type Criterion, referenceChecks } from "../../lib/utils/codeCriteria";

export function CriteriaResults({
  items,
  previous,
}: {
  items: Criterion[];
  previous: Criterion[];
}) {
  if (!items.length) return null;
  return (
    <ul aria-label="Acceptance results" aria-live="polite">
      {items.map(({ rule, error }, index) => (
        <li
          className={"wrap-anywhere " + (error ? "text-danger" : "")}
          key={index}
        >
          {error ?? "Passed"} · <code>{rule}</code>
          {previous[index] && !error && previous[index].error
            ? " · now passes"
            : ""}
          {previous[index] && error && !previous[index].error
            ? " · regression"
            : ""}
        </li>
      ))}
    </ul>
  );
}
export default function CodeCriteria({
  filename,
  reference,
  value,
  change,
}: {
  filename: string;
  reference?: string;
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
      {/\.json$/i.test(filename) && (
        <p className="text-muted mt-2">
          Use a JSON pointer to check a value, for example{" "}
          <code>at /items/0/enabled = true</code>. Use double quotes for strings
          and no spaces in the pointer.
        </p>
      )}
      {/\.[cm]?[jt]sx?$/i.test(filename) && (
        <p className="text-muted mt-2">
          Try <code>add(2, 3) = 5</code> for a named function declaration with
          one arithmetic return. Only safe integers and + - * / % are supported.
          This compares the expression without calling the function.
        </p>
      )}
      {reference &&
        /\.[cm]?[jt]sx?$/i.test(filename) &&
        referenceChecks(reference, value).map((rule) => (
          <button
            type="button"
            className={BUTTON + " text-ember min-h-control wrap-anywhere"}
            key={rule}
            onClick={() =>
              change([value.trimEnd(), rule].filter(Boolean).join("\n"))
            }
          >
            Add from reference · {rule}
          </button>
        ))}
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
