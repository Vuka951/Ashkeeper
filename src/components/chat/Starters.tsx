import { UsersRound } from "lucide-react";
import { cinders } from "../../lib/constants/cinders";
import { BUTTON } from "../../lib/constants/styles";

const chip =
  BUTTON +
  " min-h-control border border-line px-3 text-muted hover:bg-raised hover:text-ink";

export default function Starters({
  assistants,
  select,
}: {
  assistants: () => void;
  select: (c: (typeof cinders)[number]) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {cinders.slice(0, 3).map((c) => (
        <button
          key={c.name}
          title={c.starter.trim().replace(/:$/, "")}
          className={chip}
          onClick={() => select(c)}
        >
          <c.icon size={16} className="text-ember" />
          {c.name}
        </button>
      ))}
      <button
        className={chip}
        title="Choose a specialist or create your own assistant"
        onClick={assistants}
      >
        <UsersRound size={16} className="text-lilac" />
        Assistants
      </button>
    </div>
  );
}
