import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { FolderOpen, FolderPlus, Search } from "lucide-react";
import { planAction, runAction } from "../../lib/queries/agent";
import { stop } from "../../lib/queries/desktop";
import type { Plan } from "../../lib/utils/plan";
import { FIELD, ROW, BUTTON, ACTION } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
export default function FileAgent({
  model,
  close,
  insert,
}: {
  model?: string;
  close: () => void;
  insert: (s: string) => void;
}) {
  const [task, setTask] = useState("");
  const [plan, setPlan] = useState<Plan>({ kind: "find", value: "" });
  const propose = useMutation({
    mutationFn: planAction,
    onSuccess: (action) => {
      if (action) setPlan(action);
    },
  });
  const run = useMutation({ mutationFn: runAction });
  const report = run.data;
  const pending = propose.isPending || run.isPending;
  function change(next: Plan) {
    run.reset();
    propose.reset();
    setPlan(next);
  }
  function dismiss() {
    if (run.isPending) return;
    if (propose.isPending) void stop();
    close();
  }
  return (
    <Sheet
      title="File agent"
      description="Search filenames or make one folder. You choose the location each time. The model never sees your files."
      close={dismiss}
    >
      {model && (
        <form
          className="mb-5 border-b border-edge pb-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending && task.trim()) {
              run.reset();
              setPlan({ kind: "find", value: "" });
              propose.mutate({ model, task });
            }
          }}
        >
          <label className="block text-sm">
            Ask the Keeper to suggest an action
            <input
              className={FIELD + " mt-1.5"}
              placeholder="Find my invoices"
              disabled={pending}
              value={task}
              maxLength={500}
              onChange={(e) => {
                setTask(e.target.value);
                change({ kind: "find", value: "" });
              }}
            />
          </label>
          {propose.isPending ? (
            <button className={ROW} type="button" onClick={() => stop()}>
              Stop planning
            </button>
          ) : (
            <button
              className={BUTTON + " mt-3 h-8 text-ember"}
              disabled={!task.trim() || pending}
            >
              Suggest action
            </button>
          )}
          {propose.isError && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {String(propose.error)}
            </p>
          )}
        </form>
      )}
      <fieldset disabled={pending}>
        <legend className="mb-2 text-sm">
          {propose.data ? "Review the suggestion" : "Choose an action"}
        </legend>
        <div className="mb-4 flex gap-1 rounded-xl bg-sidebar p-1">
          {(["find", "create"] as const).map((kind) => (
            <button
              className={
                BUTTON +
                " h-10 flex-1 aria-pressed:bg-hover aria-pressed:text-ember"
              }
              aria-pressed={kind === plan.kind}
              key={kind}
              onClick={() => change({ kind, value: "" })}
            >
              {kind === "find" ? (
                <>
                  <Search size={16} />
                  Find files
                </>
              ) : (
                <>
                  <FolderPlus size={16} />
                  Create folder
                </>
              )}
            </button>
          ))}
        </div>
        <label className="block text-sm">
          {plan.kind === "find" ? "Filename contains" : "New folder name"}
          <input
            className={FIELD + " mt-1.5"}
            value={plan.value}
            maxLength={80}
            onChange={(e) => change({ ...plan, value: e.target.value })}
          />
        </label>
        <p className="my-3 text-caption text-muted">
          {plan.kind === "find"
            ? "Search up to six levels deep. File contents stay closed."
            : "You’ll confirm the name and location before creation."}
        </p>
        <button
          className={ACTION}
          disabled={!plan.value.trim() || pending}
          onClick={() => run.mutate({ ...plan, value: plan.value.trim() })}
        >
          <FolderOpen size={16} />
          {plan.kind === "find"
            ? "Choose folder and search"
            : "Choose parent folder"}
        </button>
      </fieldset>
      {run.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {String(run.error)}
        </p>
      )}
      {report && (
        <div role="status" className="mt-4 text-sm">
          {report.created ? (
            <p>Created “{plan.value}”.</p>
          ) : (
            <>
              <p>
                {report.matches.length === 0
                  ? "No files matched."
                  : report.matches.length + " matches"}
                {(report.limited || report.skipped > 0) &&
                  " Some entries were skipped."}
              </p>
              <ul className="my-2 max-h-36 overflow-auto text-muted">
                {report.matches.map((file, i) => (
                  <li className="py-1 wrap-anywhere" key={i}>
                    {file}
                  </li>
                ))}
              </ul>
              {report.matches.length > 0 && (
                <button
                  className={BUTTON + " text-ember"}
                  onClick={() => insert(report.matches.join("\n"))}
                >
                  Add filenames to draft
                </button>
              )}
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
