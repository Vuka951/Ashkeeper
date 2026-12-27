import { useEffect, useRef, useState } from "react";
import { ACTION, BUTTON } from "../../lib/constants/styles";
import { planCode, type Brief } from "../../lib/queries/codeAgent";
import { stop } from "../../lib/queries/desktop";

export default function CodeSession({
  model,
  brief,
}: {
  model: string;
  brief: Brief;
}) {
  const active = useRef<AbortController | null>(null);
  const [pending, status] = useState("");
  const [error, warn] = useState("");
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
        Only the goal, source filename and shown lines go to your local model.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className={ACTION}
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
        {pending && (
          <button className={BUTTON} type="button" onClick={cancel}>
            Stop
          </button>
        )}
      </div>
      {pending && <p role="status">{pending}</p>}
      {error && (
        <p role="alert" className="wrap-anywhere text-danger">
          {error}
        </p>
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
