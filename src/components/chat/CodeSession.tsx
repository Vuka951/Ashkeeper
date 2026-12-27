import { reviewEdits } from "../../lib/utils/codeChecks";
import type { Source } from "../../lib/utils/codeSource";
import { lineDiff, type Edit } from "../../lib/utils/codeEdits";
import { useMemo, useEffect, useRef, useState } from "react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import { proposeCode, planCode, type Brief } from "../../lib/queries/codeAgent";
import { stop } from "../../lib/queries/desktop";

export default function CodeSession({
  model,
  file,
  brief,
}: {
  model: string;
  file: Source;
  brief: Brief;
}) {
  const active = useRef<AbortController | null>(null);
  const [pending, status] = useState("");
  const [error, warn] = useState("");
  const [edits, propose] = useState<Edit[]>([]);
  const review = useMemo(
    () => (edits.length ? reviewEdits(file, edits) : undefined),
    [file, edits],
  );
  const [repair, retrying] = useState("");
  const [plan, note] = useState("");
  function cancel() {
    const controller = active.current;
    if (!controller || controller.signal.aborted) return;
    controller.abort();
    void stop().catch(() => {});
  }
  useEffect(
    () => () => {
      cancel();
      active.current = null;
    },
    [],
  );
  async function run(
    label: string,
    step: (signal: AbortSignal) => Promise<void>,
  ) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    status(label);
    warn("");
    try {
      await step(controller.signal);
    } catch (e) {
      if (!controller.signal.aborted) warn(String(e));
    } finally {
      if (active.current === controller) {
        active.current = null;
        status("");
      }
    }
  }
  return (
    <>
      <p className="text-caption text-muted">
        The local model sees the goal, filename, shown lines and the plan if
        present. A failed edit check allows one correction.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={BUTTON + " text-ember min-h-control"}
          disabled={!!pending}
          onClick={() =>
            void run("Planning…", async (signal) => {
              const text = await planCode(model, brief, signal);
              if (!signal.aborted) note(text);
            })
          }
        >
          Plan change
        </button>
        <button
          type="button"
          className={ACTION}
          disabled={!!pending}
          onClick={() =>
            void run("Drafting changes…", async (signal) => {
              retrying("");
              const input = plan
                ? { ...brief, draftPlan: plan.slice(0, 400) }
                : brief;
              const changes = await proposeCode(
                model,
                file,
                input,
                signal,
                (issue) => {
                  status("Correcting changes…");
                  retrying(issue);
                },
              );
              if (!signal.aborted) propose(changes);
            })
          }
        >
          {edits.length ? "Propose again" : "Propose changes"}
        </button>
        {pending && (
          <button className={BUTTON} type="button" onClick={cancel}>
            Stop
          </button>
        )}
      </div>
      {pending && <p role="status">{pending}</p>}
      {repair && <p className="text-muted">First attempt · {repair}</p>}
      {error && (
        <p role="alert" className="wrap-anywhere text-danger">
          {error}
        </p>
      )}
      {edits.length > 0 && (
        <section className="space-y-2" aria-label="Proposed changes">
          <h3 className="font-semibold">Proposed changes</h3>
          <p>
            Original lines begin with − and replacements with +. Nothing has run
            or changed on disk.
          </p>
          {edits.map((edit) => (
            <div key={edit.line}>
              <div className="text-caption text-muted">Line {edit.line}</div>
              <pre className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-coal p-3 text-xs select-text">
                {lineDiff(edit)}
              </pre>
            </div>
          ))}
          {review?.error && (
            <p role="alert" className="text-danger">
              {review.error}
            </p>
          )}
          {review?.result && (
            <>
              <p role="status">Passed · {review.result.checks.join(" · ")}</p>
              {review.result.warnings.map((w) => (
                <p key={w} className="text-ember">
                  {w}
                </p>
              ))}
              <details>
                <summary className="cursor-pointer">
                  Preview revised file
                </summary>
                <pre
                  className="max-h-60 overflow-auto rounded-lg bg-coal p-3 text-xs select-text"
                  tabIndex={0}
                >
                  {review.result.text}
                </pre>
              </details>
            </>
          )}
        </section>
      )}
      {plan && (
        <div>
          <h3 className="font-semibold">Proposed plan</h3>
          <p className="whitespace-pre-wrap wrap-anywhere">{plan}</p>
        </div>
      )}
    </>
  );
}
