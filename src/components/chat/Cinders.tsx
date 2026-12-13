import Sheet from "../shared/Sheet";
import { cinders } from "../../lib/constants/cinders";
import type { Cinder } from "../../lib/types/chat";
import { ROW } from "../../lib/constants/styles";
import { Check } from "lucide-react";
export default function Cinders({
  selected,
  select,
  close,
}: {
  selected: Cinder | null;
  select: (c: Cinder | null) => void;
  close: () => void;
}) {
  return (
    <Sheet
      title="Cinders"
      description="Pick a set of instructions for this chat. Cinders guide the model and have no access to your computer."
      close={close}
    >
      {cinders.map((c) => (
        <button
          key={c.name}
          className={ROW + " items-start! py-3 text-left"}
          onClick={() => select(c)}
        >
          <c.icon size={18} className="mt-0.5 shrink-0 text-ember" />
          <span>
            <span className="flex items-center gap-2">
              {c.name}
              {selected?.name === c.name && <Check size={16} />}
            </span>
            <span className="mt-1 block font-normal text-muted">
              {c.instruction}
            </span>
          </span>
        </button>
      ))}
      <button className={ROW + " mt-2"} onClick={() => select(null)}>
        General chat{!selected && <Check size={16} />}
      </button>
    </Sheet>
  );
}
