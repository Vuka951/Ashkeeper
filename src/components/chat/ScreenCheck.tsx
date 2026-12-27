import { useState } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { expectedLines } from "../../lib/utils/screenLineDiff";

export default function ScreenCheck({
  first,
  second,
}: {
  first?: string[];
  second: string[];
}) {
  const [active, toggle] = useState(false);
  const [value, setValue] = useState("");
  const before = first && expectedLines(first, value);
  const after = expectedLines(second, value);
  function evidence(hits: number[]) {
    return hits.length
      ? "matched on " +
          (hits.length === 1 ? "line " : "lines ") +
          hits.join(", ")
      : "no matching line";
  }
  return (
    <section aria-label="Expected text">
      <button
        className={BUTTON + " min-h-control text-ember"}
        type="button"
        aria-expanded={active}
        onClick={() => {
          toggle(!active);
          setValue("");
        }}
      >
        {active ? "Clear expected text" : "Check expected text"}
      </button>
      {active && (
        <>
          <label className="block">
            Exact line to find
            <input
              className={LABELED_FIELD}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              type="text"
              maxLength={300}
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </label>
          <p className="text-muted">
            Checks whole recognized lines, including case. Confirm the result on
            your screen. OCR can miss or misread text.
          </p>
          <div role="status">
            {before && <p>First image · {evidence(before)}</p>}
            {after ? (
              <p>
                {first ? "Second image" : "Current reading"} · {evidence(after)}
              </p>
            ) : (
              value && <p>Enter a visible line without control characters.</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
