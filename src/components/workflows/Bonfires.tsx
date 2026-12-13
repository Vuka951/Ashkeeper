import { useState } from "react";
import { Pencil, Plus, Play } from "lucide-react";
import Sheet from "../shared/Sheet";
import WorkflowRun from "./WorkflowRun";
import WorkflowEditor from "./WorkflowEditor";
import type { Model, Workflow } from "../../lib/types/chat";
import { cinders } from "../../lib/constants/cinders";
import { ICON, ROW } from "../../lib/constants/styles";
import { useCollection } from "../../lib/queries/useCollection";
export default function Bonfires({
  model,
  close,
  insert,
  draft,
}: {
  model?: Model;
  close: () => void;
  insert: (s: string) => void;
  draft: string;
}) {
  const library = useCollection("workflows");
  const custom = useCollection("cinders");
  const [edit, setEdit] = useState<Workflow>();
  const [flow, setFlow] = useState<Workflow>();
  const choices = [...custom.items, ...cinders];
  const save = library.save;
  const failed = library.failed || custom.failed;
  return (
    <Sheet
      title={
        flow?.name ??
        (edit ? (edit.id ? "Edit Bonfire" : "New Bonfire") : "Bonfires")
      }
      close={close}
      description={
        flow
          ? "Only the text below goes to the first step. Closing stops the run and clears its output."
          : edit
            ? "Pick two to five Cinders. This saves a copy of each instruction."
            : "A Bonfire runs Cinders in order. Each reply becomes the input for the next step."
      }
    >
      {save.isError && (
        <p role="alert" className="text-danger">
          {String(save.error)}
        </p>
      )}
      {flow ? (
        <WorkflowRun
          flow={flow}
          model={model}
          initial={draft}
          insert={insert}
          back={() => setFlow(undefined)}
        />
      ) : edit ? (
        <WorkflowEditor
          initial={edit}
          choices={choices}
          existing={library.items}
          pending={save.isPending}
          save={(next) =>
            save.mutate(
              [next, ...library.items.filter((f) => f.id !== next.id)],
              {
                onSuccess: () => {
                  setEdit(undefined);
                  setFlow(next);
                },
              },
            )
          }
          back={() => setEdit(undefined)}
          remove={() =>
            save.mutate(
              library.items.filter((f) => f.id !== edit.id),
              { onSuccess: () => setEdit(undefined) },
            )
          }
        />
      ) : failed ? (
        <button
          className={ROW}
          onClick={() => {
            library.retry();
            custom.retry();
          }}
        >
          Retry opening Bonfires
        </button>
      ) : (
        <>
          <button
            className={ROW + " text-ember!"}
            disabled={library.loading || custom.loading}
            onClick={() =>
              setEdit({ id: "", name: "", steps: [cinders[0], cinders[2]] })
            }
          >
            <Plus size={17} />
            New Bonfire
          </button>
          {library.items.map((f) => (
            <div key={f.id} className="flex items-center">
              <button
                className={ROW + " min-w-0 flex-1 py-3 text-left"}
                onClick={() => setFlow(f)}
              >
                <Play className="shrink-0" size={16} />
                <span className="min-w-0 truncate">
                  {f.name}
                  <span className="block truncate text-caption text-muted">
                    {f.steps.map((s) => s.name).join(" → ")}
                  </span>
                </span>
              </button>
              <button
                className={ICON}
                title={"Edit " + f.name}
                aria-label={"Edit " + f.name}
                onClick={() => setEdit(f)}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
        </>
      )}
    </Sheet>
  );
}
