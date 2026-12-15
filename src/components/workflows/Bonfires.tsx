import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Pencil, Plus, Play } from "lucide-react";
import Sheet from "../shared/Sheet";
import WorkflowRun from "./WorkflowRun";
import WorkflowEditor from "./WorkflowEditor";
import FileRun from "./FileRun";
import type { Model, Workflow } from "../../lib/types/chat";
import { cinders } from "../../lib/constants/cinders";
import { ICON, ROW, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { useCollection } from "../../lib/queries/useCollection";
import { actions, type Command } from "../../lib/utils/plan";
import { planAction } from "../../lib/queries/agent";
import { stop } from "../../lib/queries/desktop";

// Keep file-only Bonfires in the collection chat can invoke by name.
function fileFlow(command: Command): Workflow {
  return {
    id: command.id,
    name: command.name,
    steps: [],
    files: command.steps,
  };
}
type View =
  | { kind: "library" }
  | { kind: "edit" | "run"; flow: Workflow }
  | { kind: "files"; flow: Workflow; input: string };

export default function Bonfires({
  model,
  close,
  insert,
  draft,
  releaseChat,
}: {
  model?: Model;
  close: () => void;
  insert: (s: string) => void;
  draft: string;
  releaseChat: () => Promise<void>;
}) {
  const library = useCollection("workflows");
  const commands = useCollection("commands");
  const custom = useCollection("cinders");
  const [view, setView] = useState<View>({ kind: "library" });
  const [task, setTask] = useState("");
  const all = [...library.items, ...commands.items.map(fileFlow)];
  const collections = [library, commands, custom];
  const failed = collections.some((c) => c.failed);
  const saving = library.save.isPending || commands.save.isPending;
  const propose = useMutation({
    mutationFn: planAction,
    onSuccess: (result) => {
      if (!result) return;
      const flow = fileFlow(result.command);
      if (flow.id) run(flow, result.input);
      else setView({ kind: "edit", flow });
    },
  });
  const busy =
    saving || propose.isPending || collections.some((c) => c.loading);
  const error = library.save.error ?? commands.save.error ?? propose.error;
  function back() {
    library.save.reset();
    commands.save.reset();
    propose.reset();
    setView({ kind: "library" });
  }
  function run(flow: Workflow, input = "") {
    if (flow.steps.length) setView({ kind: "run", flow });
    else setView({ kind: "files", flow, input });
  }
  function persist(flow: Workflow, remove = false) {
    const onSuccess = () => (remove ? back() : run(flow));
    if (flow.steps.length) {
      const rest = library.items.filter((item) => item.id !== flow.id);
      library.save.mutate(remove ? rest : [flow, ...rest], { onSuccess });
    } else if (flow.files) {
      const rest = commands.items.filter((item) => item.id !== flow.id);
      const command = { id: flow.id, name: flow.name, steps: flow.files };
      commands.save.mutate(remove ? rest : [command, ...rest], { onSuccess });
    }
  }
  if (view.kind === "files" && view.flow.files)
    return (
      <FileRun
        name={view.flow.name}
        files={view.flow.files}
        initial={view.input}
        back={back}
        close={close}
        insert={insert}
        releaseChat={releaseChat}
      />
    );
  return (
    <Sheet
      title={
        view.kind === "run"
          ? view.flow.name
          : view.kind === "edit"
            ? view.flow.id
              ? "Edit Bonfire"
              : "New Bonfire"
            : "Bonfires"
      }
      close={() => {
        if (saving) return;
        if (propose.isPending) void stop();
        close();
      }}
      description={
        view.kind === "run"
          ? "Each Cinder gets the previous reply. Closing stops the run and clears its output."
          : view.kind === "edit"
            ? "Choose up to five steps. Put Cinders before file actions."
            : "Chain Cinders and file actions. Run file-only Bonfires by name in chat."
      }
    >
      {error && (
        <p role="alert" className="mb-3 text-sm text-danger">
          {String(error)}
        </p>
      )}
      {view.kind === "run" ? (
        <WorkflowRun
          flow={view.flow}
          model={model}
          initial={draft}
          insert={insert}
          back={back}
          review={(input) => setView({ kind: "files", flow: view.flow, input })}
        />
      ) : view.kind === "edit" ? (
        <WorkflowEditor
          initial={view.flow}
          choices={[...custom.items, ...cinders]}
          existing={all}
          pending={busy || failed}
          save={(flow) => persist(flow)}
          remove={() => persist(view.flow, true)}
          back={back}
        />
      ) : failed ? (
        <button
          className={ROW}
          onClick={() => collections.forEach((c) => c.retry())}
        >
          Retry opening Bonfires
        </button>
      ) : (
        <>
          <button
            className={ROW + " text-ember!"}
            disabled={busy}
            onClick={() => {
              propose.reset();
              setView({
                kind: "edit",
                flow: { id: "", name: "", steps: [cinders[0]] },
              });
            }}
          >
            <Plus size={17} /> New Bonfire
          </button>
          {all.map((f) => (
            <div
              key={(f.steps.length ? "text" : "file") + f.id}
              className="flex items-center border-t border-line"
            >
              <button
                className={ROW + " min-w-0 flex-1 py-3 text-left"}
                disabled={busy}
                onClick={() => run(f)}
              >
                <Play className="shrink-0" size={16} />
                <span className="min-w-0 truncate">
                  {f.name}
                  <span className="block truncate text-caption text-muted">
                    {[
                      ...f.steps.map((s) => s.name),
                      ...(f.files ?? []).map((s) => actions[s.kind]),
                    ].join(" → ")}
                  </span>
                </span>
              </button>
              <button
                className={ICON}
                disabled={busy}
                title={"Edit " + f.name}
                aria-label={"Edit " + f.name}
                onClick={() => {
                  propose.reset();
                  setView({ kind: "edit", flow: f });
                }}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
          {model && (
            <details className="mt-2 border-t border-line pt-3 text-sm">
              <summary className="cursor-pointer text-muted">
                Ask the Keeper to suggest file steps
              </summary>
              <form
                className="mt-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!busy && task.trim())
                    propose.mutate({
                      model: model.id,
                      task,
                      commands: commands.items,
                    });
                }}
              >
                <label className="block">
                  Describe a task
                  <input
                    className={LABELED_FIELD}
                    value={task}
                    maxLength={500}
                    placeholder="Find my invoices"
                    disabled={busy}
                    onChange={(e) => setTask(e.target.value)}
                  />
                </label>
                <p className="my-2 text-caption text-muted">
                  The model sees your request and up to 20 saved names. You
                  review the steps before they run.
                </p>
                {propose.isPending ? (
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={() => stop()}
                  >
                    Stop planning
                  </button>
                ) : (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    disabled={busy || !task.trim()}
                  >
                    Suggest steps
                  </button>
                )}
              </form>
            </details>
          )}
        </>
      )}
    </Sheet>
  );
}
