import { Undo2, Redo2 } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";
import type { EditHistory } from "../../lib/utils/editHistory";
export function actions<T>(
  state: EditHistory<T>,
  name: string,
  onStep: (redo: boolean) => void,
  busy = false,
) {
  if (!state.past.length && !state.future.length) return null;
  return (
    <span className="inline-flex items-center gap-3 text-ember">
      {([false, true] as const).map((redo) => {
        const action = redo ? "Redo" : "Undo";
        if (!(redo ? state.future : state.past).length) return null;
        return (
          <button
            key={action}
            type="button"
            className={BUTTON + " min-h-control"}
            disabled={busy}
            title={action + " " + name}
            aria-label={action + " " + name}
            onClick={() => onStep(redo)}
          >
            {redo ? <Redo2 size={15} /> : <Undo2 size={15} />}
            {action}
          </button>
        );
      })}
    </span>
  );
}
