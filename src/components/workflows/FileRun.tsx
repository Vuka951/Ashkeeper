import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { FolderOpen } from "lucide-react";
import {
  choose,
  forget,
  execute,
  type Folder,
  type Report,
} from "../../lib/queries/agent";
import {
  actions,
  defaults,
  expand,
  needsInput,
  ready,
  type Plan,
} from "../../lib/utils/plan";
import { LABELED_FIELD, BUTTON, ACTION } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
import FolderAccess from "../agent/FolderAccess";

export default function FileRun({
  name,
  files,
  initial,
  back,
  close,
  insert,
  releaseChat,
}: {
  name: string;
  files: Plan[];
  initial: string;
  back: () => void;
  close: () => void;
  insert: (s: string) => void;
  releaseChat: () => Promise<void>;
}) {
  const [input, setInput] = useState(initial);
  const [permissions, setPermissions] = useState(defaults);
  const [folder, setFolder] = useState<Folder | null>(null);
  const [results, setResults] = useState<{ step: Plan; report: Report }[]>([]);
  const controller = useRef<AbortController | null>(null);

  const steps = expand(files, input);
  const variable = needsInput(files);
  const run = useMutation({
    mutationFn: async () => {
      setResults([]);
      controller.current = new AbortController();
      if (!folder) await releaseChat();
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

  const pending = run.isPending || disconnect.isPending;
  function dismiss(next: () => void) {
    if (pending) return;
    if (folder) disconnect.mutate(undefined, { onSuccess: next });
    else next();
  }
  const allowed =
    ready(steps, permissions) &&
    (!variable || (!!input.trim() && input.length <= 500));
  const error = run.error ?? disconnect.error;
  return (
    <Sheet
      title={name}
      description={
        folder
          ? "Review the steps before running them again."
          : "Review the file steps before choosing a folder."
      }
      close={() => dismiss(close)}
    >
      <fieldset className="min-w-0 text-sm" disabled={pending}>
        {variable && (
          <label className="mb-3 block">
            Input for this run
            <textarea
              className={LABELED_FIELD}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setResults([]);
                run.reset();
              }}
            />
          </label>
        )}
        <ol className="list-decimal space-y-2 pl-5 wrap-anywhere">
          {(variable && !input.trim() ? files : steps).map((s, i) => (
            <li key={i}>
              <span className="font-medium">{actions[s.kind]}</span> ·{" "}
              <span className="whitespace-pre-wrap">{s.value}</span>
              {s.kind === "append" && (
                <p className="mt-1 whitespace-pre-wrap text-muted">{s.text}</p>
              )}
            </li>
          ))}
        </ol>
        <FolderAccess
          path={folder?.path}
          permissions={permissions}
          change={setPermissions}
          disconnect={() => disconnect.mutate()}
        />
        {!allowed && files.some((s) => permissions[s.kind] === "block") && (
          <p className="mb-2 text-sm text-danger">
            A step is blocked by folder permissions.
          </p>
        )}
        {variable && input.length > 500 ? (
          <p className="mb-2 text-sm text-danger" role="alert">
            Shorten the input to 500 characters. It has {input.length}.
          </p>
        ) : (
          !ready(steps, defaults) &&
          (!variable || input.trim()) && (
            <p className="mb-2 text-sm text-muted">
              Check names and lengths. Use one name without a path. Notes need a
              .txt or .md filename and up to 500 characters of text.
            </p>
          )
        )}
        <div className="flex items-center justify-between gap-3">
          <button className={BUTTON} onClick={() => dismiss(back)}>
            Back
          </button>
          <button
            className={ACTION}
            disabled={!allowed}
            onClick={() => run.mutate()}
          >
            <FolderOpen size={16} />
            {run.isPending
              ? "Running…"
              : folder
                ? "Run file steps"
                : "Choose folder and run"}
          </button>
        </div>
      </fieldset>

      {run.isPending && steps.length > 1 && (
        <button
          className={BUTTON + " ml-3"}
          onClick={() => controller.current?.abort()}
        >
          Stop after step
        </button>
      )}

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
