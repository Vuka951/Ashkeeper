import { cinders } from "../../lib/constants/cinders";
import { BUTTON } from "../../lib/constants/styles";
export default function Starters({
  assistants,
  select,
}: {
  assistants: () => void;
  select: (c: (typeof cinders)[number]) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-1">
      <button
        className={BUTTON + " text-ember min-h-control px-2"}
        onClick={assistants}
      >
        Assistants
      </button>
      {cinders.slice(0, 3).map((c) => (
        <button
          key={c.name}
          className={
            BUTTON + " h-10 px-3 text-muted hover:bg-raised hover:text-ink"
          }
          onClick={() => select(c)}
        >
          <c.icon size={16} className="text-ember" />
          {c.name}
        </button>
      ))}
    </div>
  );
}
