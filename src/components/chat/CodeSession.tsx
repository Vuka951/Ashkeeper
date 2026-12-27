import type { Accept } from "../../lib/utils/codeRevisions";
import CodeReview from "./CodeReview";
import type { Source } from "../../lib/utils/codeSource";
import { type Edit } from "../../lib/utils/codeEdits";
import { useEffect, useRef, useState } from "react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import {
  assessCode,
  repairDiagnostic,
  proposeCode,
  planCode,
  type Brief,
} from "../../lib/queries/codeAgent";
import { stop } from "../../lib/queries/desktop";

export default function CodeSession({
  criteria,
  model,
  file,
  accept,
  brief,
}: {
  criteria: string;
  model: string;
  file: Source;
  accept: Accept;
  brief: Brief;
}) {
  const active = useRef<AbortController | null>(null);
  const [pending, status] = useState("");
  const [error, warn] = useState("");
  const [edits, propose] = useState<Edit[]>([]);
  const [revision, renew] = useState(0);
  const [assessment, report] = useState("");
  const [repair, retrying] = useState("");
  const [plan, note] = useState("");
  const latestCriteria = useRef(criteria);
  useEffect(() => {
    latestCriteria.current = criteria;
  }, [criteria]);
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
  async function proposeDraft(
    signal: AbortSignal,
    draft: string,
    review: boolean,
  ) {
    status("Drafting changes…");
    retrying("");
    const input = draft ? { ...brief, draftPlan: draft.slice(0, 400) } : brief;
    const changes = await proposeCode(model, file, input, signal, (issue) => {
      status("Correcting changes…");
      retrying(issue);
    });
    if (!signal.aborted) {
      report("");
      propose(changes);
      renew((n) => n + 1);
    }

    if (review && !signal.aborted) {
      status("Reviewing proposed changes…");
      const feedback = await assessCode(model, file, brief, changes, signal);
      if (!signal.aborted) report(feedback);
    }
  }
  return (
    <>
      <p className="text-caption text-muted">
        The local model sees the goal, selected filenames, preview lines and any
        plan. A failed edit check allows one correction.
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
          className={BUTTON + " text-ember min-h-control"}
          disabled={!!pending}
          onClick={() =>
            void run("Drafting changes…", async (signal) => {
              await proposeDraft(signal, plan, false);
            })
          }
        >
          {edits.length ? "Propose again" : "Propose changes"}
        </button>
        <button
          type="button"
          className={ACTION}
          disabled={!!pending}
          onClick={() =>
            void run("Planning…", async (signal) => {
              const draft = await planCode(model, brief, signal);
              if (signal.aborted) return;
              note(draft);
              await proposeDraft(signal, draft, true);
            })
          }
        >
          Plan, edit and review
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
        <CodeReview
          correct={(diagnostic) =>
            void run("Repairing failed check…", async (signal) => {
              retrying("");
              const changes = await repairDiagnostic(
                model,
                file,
                brief,
                diagnostic,
                signal,
              );
              if (signal.aborted) return;
              if (latestCriteria.current !== criteria)
                throw Error("The checks changed. Request a fresh repair.");
              report("");
              propose(changes);
              renew((n) => n + 1);
            })
          }
          criteria={criteria}
          key={revision}
          assessment={assessment}
          file={file}
          initial={edits}
          accept={accept}
          pending={!!pending}
        />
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
