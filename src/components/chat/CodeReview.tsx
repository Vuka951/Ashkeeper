import { evidence } from "../../lib/utils/codeEvidence";
import { checkCriteria } from "../../lib/utils/codeCriteria";
import { CriteriaResults } from "./CodeCriteria";
import type { Accept } from "../../lib/utils/codeRevisions";
import { hasParser, useInspection } from "./CodeSyntax";
import CodeExport from "./CodeExport";
import { useMemo, useState } from "react";
import { reviewEdits } from "../../lib/utils/codeChecks";
import { lineDiff, type Edit } from "../../lib/utils/codeEdits";
import type { Source } from "../../lib/utils/codeSource";
import { BUTTON, LABELED_FIELD, CHECKBOX } from "../../lib/constants/styles";

export default function CodeReview({
  criteria,
  correct,
  manual,
  initial,
  assessment,
  file,
  accept,
  pending,
}: {
  criteria: string;
  correct?: (diagnostic: string) => void;
  manual?: boolean;
  initial: Edit[];
  assessment: string;
  file: Source;
  accept: Accept;
  pending: boolean;
}) {
  const [edits, set] = useState(initial);
  const [skipped, skip] = useState<number[]>([]);
  const included = useMemo(
    () => edits.filter((e) => !skipped.includes(e.line)),
    [edits, skipped],
  );
  const review = useMemo(() => reviewEdits(file, included), [file, included]);
  const [attempt, later] = useState(0);
  // Text-only rules never need another parse. Keep them out of the worker.
  const examples = criteria
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[A-Za-z_$][\w$]*\(/.test(line))
    .join("\n");
  const request = useMemo(
    () =>
      review.result && hasParser(file)
        ? {
            ...file,
            baseline: file.text,
            text: review.result.text,
            criteria: examples,
            attempt,
          }
        : undefined,
    [file, review, examples, attempt],
  );
  const result = useInspection(request);
  const items = useMemo(
    () =>
      review.result && (!request || (result && !result.issue))
        ? checkCriteria(
            { ...file, text: review.result.text },
            criteria,
            result?.examples,
          )
        : [],
    [review, file, criteria, request, result],
  );
  const prior = useMemo(
    () => checkCriteria(file, criteria, result?.previousExamples),
    [file, criteria, result],
  );
  const failure = items.find((item) => item.error);
  const diagnostic =
    review.error ??
    result?.issue ??
    (failure ? failure.error + " Check: " + failure.rule : "");
  const blocked =
    items.some((item) => !!item.error) ||
    pending ||
    !!(request && (!result || result.issue));
  const proof = useMemo(
    () =>
      !blocked && review.result
        ? evidence(review.result.text, items, prior, result ?? undefined)
        : undefined,
    [blocked, review, items, prior, result],
  );
  return (
    <section className="space-y-2" aria-label="Proposed changes">
      <h3 className="font-semibold">Proposed changes</h3>
      <p>
        Original lines begin with − and replacements with +. Nothing has run or
        changed on disk.
      </p>
      {edits.map((edit) => (
        <div key={edit.line}>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className={CHECKBOX}
              disabled={pending}
              checked={!skipped.includes(edit.line)}
              onChange={(event) =>
                skip(
                  event.target.checked
                    ? skipped.filter((n) => n !== edit.line)
                    : [...skipped, edit.line],
                )
              }
            />
            Include line {edit.line}
          </label>
          <pre className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-coal p-3 text-xs select-text">
            {lineDiff(edit)}
          </pre>
          <details open={manual}>
            <summary className="cursor-pointer text-ember">
              Revise line {edit.line}
            </summary>
            <label className="block mt-2">
              Replacement for line {edit.line}
              <textarea
                className={LABELED_FIELD + " font-mono"}
                value={edit.after}
                maxLength={4000}
                spellCheck={false}
                disabled={pending || skipped.includes(edit.line)}
                onChange={(event) =>
                  set(
                    edits.map((e) =>
                      e === edit ? { ...e, after: event.target.value } : e,
                    ),
                  )
                }
              />
            </label>
          </details>
        </div>
      ))}
      <button
        type="button"
        className={BUTTON + " text-ember min-h-control"}
        disabled={pending || (initial === edits && !skipped.length)}
        onClick={() => {
          set(initial);
          skip([]);
        }}
      >
        {manual ? "Restore original line" : "Restore model draft"}
      </button>
      {manual && initial === edits && !skipped.length ? (
        <p>Change the replacement to check it.</p>
      ) : (
        review?.error && (
          <p role="alert" className="text-danger">
            {review.error}
          </p>
        )
      )}
      {correct &&
        initial === edits &&
        !skipped.length &&
        diagnostic &&
        diagnostic.length <= 320 && (
          <div className="space-y-1">
            <p className="text-muted wrap-anywhere">
              Send this diagnostic and the original brief to the local model for
              one replacement draft.
            </p>
            <p className="wrap-anywhere">{diagnostic}</p>
            <button
              type="button"
              className={BUTTON + " text-ember min-h-control"}
              disabled={pending}
              onClick={() => correct(diagnostic)}
            >
              Repair failed check
            </button>
          </div>
        )}
      {review?.result && (
        <>
          {assessment && initial === edits && !skipped.length && (
            <div>
              <h4 className="font-semibold">
                Model review · suggested tests only
              </h4>
              <p className="whitespace-pre-wrap wrap-anywhere">{assessment}</p>
            </div>
          )}
          <p role="status">Passed · {review.result.checks.join(" · ")}</p>
          {request &&
            (result === null ? (
              <div>
                <p role="alert">Could not check the revised syntax.</p>
                <button
                  type="button"
                  className={BUTTON + " text-ember min-h-control"}
                  onClick={() => later(attempt + 1)}
                >
                  Retry syntax check
                </button>
              </div>
            ) : !result ? (
              <p role="status">Checking revised syntax…</p>
            ) : (
              <>
                {result.issue ? (
                  <p role="alert" className="text-danger">
                    Revised syntax · {result.issue}
                  </p>
                ) : (
                  <p role="status">
                    Babel parsed the revision. Types and behavior are unchecked.
                  </p>
                )}
                {result.notes.map((note) => (
                  <p key={note} className="text-ember wrap-anywhere">
                    {note}
                  </p>
                ))}
                {result.originalIssue && (
                  <p className="text-muted">
                    Original syntax · {result.originalIssue}
                  </p>
                )}
              </>
            ))}
          <CriteriaResults items={items} previous={prior} />
          {review.result.warnings.map((w) => (
            <p key={w} className="text-ember">
              {w}
            </p>
          ))}
          <details>
            <summary className="cursor-pointer">Preview revised file</summary>
            <pre
              className="max-h-60 overflow-auto rounded-lg bg-coal p-3 text-xs select-text"
              tabIndex={0}
            >
              {review.result.text}
            </pre>
          </details>
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember"}
            disabled={blocked}
            onClick={() =>
              accept(review.result.text, review.result.selected, proof)
            }
          >
            Continue from revised copy
          </button>
          <CodeExport
            file={file}
            edits={review.result.selected}
            proof={proof}
            disabled={blocked}
          />
        </>
      )}
    </section>
  );
}
