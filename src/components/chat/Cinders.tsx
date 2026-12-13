import { useState } from "react";
import { Check, Flame, Pencil, Plus } from "lucide-react";
import Sheet from "../shared/Sheet";
import CinderEditor from "./CinderEditor";
import { cinders } from "../../lib/constants/cinders";
import type { Cinder } from "../../lib/types/chat";
import { ROW, ICON } from "../../lib/constants/styles";
import { useCollection } from "../../lib/queries/useCollection";
export default function Cinders({
  selected,
  select,
  close,
}: {
  selected: Cinder | null;
  select: (c: Cinder | null) => void;
  close: () => void;
}) {
  const [edit, setEdit] = useState<Cinder | null>(null);
  const { items, save, failed, loading, retry } = useCollection("cinders");
  const all: Cinder[] = [...items, ...cinders];
  return (
    <Sheet
      title={!edit ? "Cinders" : edit.id ? "Edit Cinder" : "New Cinder"}
      description={
        edit
          ? "Give the model a specific job. Include an example if the wording matters."
          : "Choose instructions for this chat. Cinders can’t run commands or open files."
      }
      close={close}
    >
      {save.isError && (
        <p role="alert" className="text-danger">
          {String(save.error)}
        </p>
      )}
      {edit ? (
        <CinderEditor
          initial={edit}
          existing={all}
          pending={save.isPending}
          back={() => {
            save.reset();
            setEdit(null);
          }}
          remove={() =>
            save.mutate(
              items.filter((c) => c.id !== edit.id),
              {
                onSuccess: () =>
                  selected?.id === edit.id ? select(null) : setEdit(null),
              },
            )
          }
          save={(next) =>
            save.mutate([next, ...items.filter((c) => c.id !== next.id)], {
              onSuccess: () => select(next),
            })
          }
        />
      ) : (
        <>
          {failed ? (
            <button className={ROW} onClick={() => retry()}>
              Retry loading your Cinders
            </button>
          ) : (
            <button
              className={ROW + " text-ember!"}
              disabled={loading}
              onClick={() => setEdit({ name: "", instruction: "" })}
            >
              <Plus size={18} />
              New Cinder
            </button>
          )}
          {all.map((c) => {
            const Icon = cinders.find((b) => b.name === c.name)?.icon ?? Flame;
            return (
              <div key={c.id ?? c.name} className="flex items-center gap-1">
                <button
                  className={
                    ROW + " min-w-0 flex-1 items-start! py-3 text-left"
                  }
                  onClick={() => select(c)}
                >
                  <Icon size={18} className="mt-0.5 shrink-0 text-ember" />
                  <span className="min-w-0 wrap-anywhere">
                    <span className="flex items-center gap-2">
                      {c.name}
                      {selected?.name === c.name && <Check size={16} />}
                    </span>
                    <span className="mt-1 line-clamp-3 font-normal text-muted">
                      {c.instruction}
                    </span>
                  </span>
                </button>
                {c.id && (
                  <button
                    className={ICON}
                    title={"Edit " + c.name}
                    aria-label={"Edit " + c.name}
                    onClick={() => setEdit(c)}
                  >
                    <Pencil size={16} />
                  </button>
                )}
              </div>
            );
          })}
          <button className={ROW + " mt-2"} onClick={() => select(null)}>
            General chat{!selected && <Check size={16} />}
          </button>
        </>
      )}
    </Sheet>
  );
}
