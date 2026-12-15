import { useRef, useState, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { Play, Square } from "lucide-react";
import type { Workflow, Model } from "../../lib/types/chat";
import { runWorkflow, type StepResult } from "../../lib/queries/workflow";
import { stop } from "../../lib/queries/desktop";
import { label } from "../../lib/utils/models";
import { ACTION, LABELED_FIELD, BUTTON } from "../../lib/constants/styles";
export default function WorkflowRun({
  flow,
  model,
  initial,
  insert,
  back,
  review,
}: {
  flow: Workflow;
  model?: Model;
  initial: string;
  insert: (s: string) => void;
  back: () => void;
  review: (input: string) => void;
}) {
  const [value, setValue] = useState(initial);
  const [results, setResults] = useState<StepResult[]>([]);
  const controller = useRef<AbortController | null>(null);
  function cancel() {
    if (controller.current && !controller.current.signal.aborted) {
      controller.current.abort();
      void stop();
    }
  }
  useEffect(() => () => cancel(), []);
  const run = useMutation({
    mutationFn: async () => {
      if (!model) return;
      controller.current = new AbortController();
      setResults([]);
      try {
        return await runWorkflow({
          flow,
          model: model.id,
          input: value,
          signal: controller.current.signal,
          onChange: setResults,
        });
      } finally {
        controller.current = null;
      }
    },
  });
  return (
    <div className="space-y-4 text-sm">
      <label className="block">
        Starting text
        <textarea
          className={LABELED_FIELD}
          value={value}
          onChange={(e) => {
            setResults([]);
            run.reset();
            setValue(e.target.value);
          }}
          disabled={run.isPending}
          placeholder="Paste text for the first step"
        />
      </label>
      <div className="flex items-center justify-between gap-3">
        <button className={BUTTON} disabled={run.isPending} onClick={back}>
          Back
        </button>
        <span className="min-w-0 flex-1 truncate text-right text-caption text-muted">
          {model ? label(model.name) : "Choose a model first"}
        </span>
        {run.isPending ? (
          <button className={ACTION} onClick={cancel}>
            <Square size={15} />
            Stop
          </button>
        ) : (
          <button
            className={ACTION}
            disabled={!model || !value.trim() || value.length > 6000}
            onClick={() => run.mutate()}
          >
            <Play size={16} />
            Run Bonfire
          </button>
        )}
      </div>
      {value.length > 6000 && (
        <p role="alert">Shorten the starting text to 6,000 characters.</p>
      )}
      <ol className="space-y-2">
        {flow.steps.map((c, i) => {
          const step = results[i];
          return (
            <li key={i} className="border-t border-edge pt-2 wrap-anywhere">
              <p className="flex items-center justify-between font-medium">
                {i + 1}. {c.name}
                <span className="text-caption text-ember">
                  {step?.complete
                    ? "Done"
                    : step && run.isPending
                      ? "Working…"
                      : ""}
                </span>
              </p>
              <p className="mt-1 text-caption text-muted">{c.instruction}</p>
              {step?.output && (
                <div className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap select-text">
                  {step.output}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!!flow.files?.length && (
        <p className="text-muted">
          You’ll review{" "}
          {flow.files.length === 1
            ? "one file step"
            : flow.files.length + " file steps"}{" "}
          before choosing a folder.
        </p>
      )}
      {run.isError && (
        <p role="alert" className="text-danger">
          {String(run.error)}
        </p>
      )}
      {run.isSuccess &&
        (run.data ? (
          <div className="flex flex-wrap items-center justify-end gap-4">
            <button
              className={flow.files ? BUTTON : ACTION}
              onClick={() => insert(run.data!)}
            >
              Append result to draft
            </button>
            {flow.files && (
              <button className={ACTION} onClick={() => review(run.data!)}>
                Review file steps
              </button>
            )}
          </div>
        ) : (
          <p role="status">Stopped. No more steps will run.</p>
        ))}
    </div>
  );
}
