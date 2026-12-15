import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { FolderOpen, Plus } from "lucide-react";
import {
  choose,
  forget,
  execute,
  planAction,
  type Folder,
  type Report,
} from "../../lib/queries/agent";
import { useCollection } from "../../lib/queries/useCollection";
import { stop } from "../../lib/queries/desktop";
import {
  actions,
  blank,
  defaults,
  expand,
  ready,
  type Command,
  type Plan,
} from "../../lib/utils/plan";
import {
  FIELD,
  LABELED_FIELD,
  BUTTON,
  ACTION,
} from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
import StepEditor from "./StepEditor";
import FolderAccess from "./FolderAccess";

const fresh = (): Command => ({ id: "", name: "", steps: [blank()] });
export default function FileAgent({
  model,
  close,
  insert,
}: {
  model?: string;
  close: () => void;
  insert: (s: string) => void;
}) {
  const { items, save, failed, loading } = useCollection("commands");
  const [task, setTask] = useState("");
  const [command, setCommand] = useState(fresh);
  const [input, setInput] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [permissions, setPermissions] = useState(defaults);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [results, setResults] = useState<{ step: Plan; report: Report }[]>([]);
  const controller = useRef<AbortController | null>(null);
  const steps = expand(command.steps, input);
  const variable = command.steps.some(
    (s) =>
      s.value.includes("{input}") ||
      (s.kind === "append" && s.text.includes("{input}")),
  );
  const run = useMutation({
    mutationFn: async () => {
      setResults([]);
      controller.current = new AbortController();
      const location = folder ?? (await choose(permissions));
      if (!location) return;
      setFolder(location);
      await execute({
        steps,
        id: location.id,
        signal: controller.current.signal,
        record: (step, report) =>
          setResults((old) => [...old, { step, report }]),
      });
    },
  });
  const disconnect = useMutation({
    mutationFn: forget,
    onSuccess: () => {
      setFolder(null);
      setPermissions(defaults);
      setResults([]);
      run.reset();
    },
  });
  const propose = useMutation({
    mutationFn: planAction,
    onSuccess: (value) => {
      if (value) load(value.command, value.input);
    },
  });
  const pending =
    propose.isPending ||
    save.isPending ||
    run.isPending ||
    disconnect.isPending;
  function load(next: Command, value = "") {
    setCommand(next);
    setInput(value);
    setDeleting(false);
    setResults([]);
    run.reset();
  }
  function edit(steps: Plan[]) {
    load({ ...command, steps }, input);
  }
  function dismiss(next: () => void) {
    if (run.isPending || save.isPending || disconnect.isPending) return;
    if (propose.isPending) void stop();
    if (folder) disconnect.mutate(undefined, { onSuccess: next });
    else next();
  }
  function persist() {
    const next = {
      ...command,
      id: command.id || crypto.randomUUID(),
      name: command.name.trim(),
    };
    save.mutate([next, ...items.filter((c) => c.id !== next.id)], {
      onSuccess: () => load(next, input),
    });
  }
  const allowed = ready(steps, permissions) && (!variable || !!input.trim());
  const error = run.error ?? propose.error ?? disconnect.error ?? save.error;
  return (
    <Sheet
      title="Commands"
      description="Save steps to run by name in chat, even without a model."
      close={() => dismiss(close)}
    >
      <fieldset className="min-w-0" disabled={pending}>
        {items.length > 0 && (
          <select
            aria-label="Saved commands"
            className={FIELD + " mb-3"}
            value={command.id}
            onChange={(e) =>
              load(items.find((c) => c.id === e.target.value) ?? fresh())
            }
          >
            <option value="">New command</option>
            {items.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {model && (
          <details className="mb-3 text-sm">
            <summary className="cursor-pointer text-ember">
              Ask the Keeper to suggest steps
            </summary>
            <p className="mt-2 text-caption text-muted">
              The model sees your request and up to 20 command names. You review
              the steps before running them.
            </p>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!pending && task.trim())
                  propose.mutate({ model, task, commands: items });
              }}
            >
              <input
                aria-label="Describe a task"
                className={FIELD}
                value={task}
                maxLength={500}
                placeholder="Find my invoices"
                onChange={(e) => setTask(e.target.value)}
              />
              <button
                className={BUTTON + " px-2 text-ember"}
                disabled={!task.trim()}
              >
                Suggest
              </button>
            </form>
          </details>
        )}
        {command.steps.map((step, i) => (
          <StepEditor
            key={i}
            index={i}
            step={step}
            onChange={(next) =>
              edit(command.steps.map((s, j) => (i === j ? next : s)))
            }
            remove={
              command.steps.length > 1
                ? () => edit(command.steps.filter((_, j) => i !== j))
                : undefined
            }
          />
        ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={command.steps.length >= 5}
            onClick={() => edit([...command.steps, blank()])}
          >
            <Plus size={15} />
            Add step
          </button>
          <details className="text-sm open:w-full" key={command.id}>
            <summary className="cursor-pointer text-ember">
              {command.id ? "Edit command" : "Save command"}
            </summary>
            <label className="mt-2 block">
              Command name
              <input
                className={LABELED_FIELD}
                maxLength={60}
                placeholder="Start a trip"
                value={command.name}
                onChange={(e) =>
                  setCommand({ ...command, name: e.target.value })
                }
              />
            </label>
            <div className="mt-2 flex justify-between">
              <button
                className={BUTTON + " min-h-control text-ember"}
                disabled={
                  loading ||
                  failed ||
                  !command.name.trim() ||
                  !ready(expand(command.steps, "sample"), defaults)
                }
                onClick={persist}
              >
                {command.id ? "Save changes" : "Save"}
              </button>
              {command.id && (
                <button
                  className={BUTTON + " text-danger"}
                  onClick={() =>
                    deleting
                      ? save.mutate(
                          items.filter((c) => c.id !== command.id),
                          { onSuccess: () => load(fresh()) },
                        )
                      : setDeleting(true)
                  }
                >
                  {deleting ? "Delete command" : "Delete"}
                </button>
              )}
            </div>
          </details>
        </div>
        <p className="mt-1 text-caption text-muted">
          Use <code>{"{input}"}</code> for a value that changes each time.
        </p>
        {variable && (
          <>
            <label className="mt-3 block text-sm">
              Input for this run
              <input
                value={input}
                className={LABELED_FIELD}
                maxLength={500}
                onChange={(e) => load(command, e.target.value)}
              />
            </label>
            {input.trim() && (
              <ol className="my-2 text-sm wrap-anywhere text-muted">
                {steps.map((s, i) => (
                  <li key={i}>
                    {actions[s.kind]} · {s.value}
                    {s.kind === "append" && " · " + s.text}
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
        <FolderAccess
          path={folder?.path}
          permissions={permissions}
          change={setPermissions}
          disconnect={() => disconnect.mutate()}
        />
        {!allowed &&
          command.steps.some((s) => permissions[s.kind] === "block") && (
            <p className="mb-2 text-sm text-danger">
              A step is blocked by folder permissions.
            </p>
          )}
        {!ready(steps, defaults) && steps.every((s) => s.value) && (
          <p className="mb-2 text-sm text-muted">
            Check names and lengths. Use one name without a path. Notes need a
            .txt or .md filename and up to 500 characters of text.
          </p>
        )}
        <button
          className={ACTION}
          disabled={!allowed}
          onClick={() => run.mutate()}
        >
          <FolderOpen size={16} />
          {run.isPending
            ? "Running…"
            : folder
              ? "Run command"
              : "Choose folder and run"}
        </button>
      </fieldset>
      {propose.isPending && (
        <button className={BUTTON + " my-2"} onClick={() => stop()}>
          Stop planning
        </button>
      )}
      {run.isPending && steps.length > 1 && (
        <button
          className={BUTTON + " ml-3"}
          onClick={() => controller.current?.abort()}
        >
          Stop after step
        </button>
      )}
      {failed && <p role="alert">Couldn’t load saved commands.</p>}
      <div role="status" className="text-sm">
        {results.map(({ step, report }, i) => (
          <div className="mt-3 wrap-anywhere" key={i}>
            {step.kind === "create" ? (
              "Created “" + step.value + "”."
            ) : step.kind === "append" ? (
              "Added text to “" + step.value + "”."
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
                  {report.matches.map((file, j) => (
                    <li key={j}>{file}</li>
                  ))}
                </ul>
                {!!report.matches.length && (
                  <button
                    disabled={pending}
                    className={BUTTON + " text-ember"}
                    onClick={() =>
                      dismiss(() => insert(report.matches.join("\n")))
                    }
                  >
                    Add filenames to draft
                  </button>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {String(error)}
        </p>
      )}
    </Sheet>
  );
}
