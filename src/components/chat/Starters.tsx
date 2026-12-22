import { UsersRound, Image, Map, Music2 } from "lucide-react";
import { cinders } from "../../lib/constants/cinders";
import { BUTTON } from "../../lib/constants/styles";

const chip =
  BUTTON +
  " min-h-control border border-line px-3 text-muted hover:bg-raised hover:text-ink";

export default function Starters({
  start,
  assistants,
  select,
}: {
  start?: (prompt: string) => void;
  assistants: () => void;
  select: (c: (typeof cinders)[number]) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap justify-center gap-2">
      {start
        ? (
            [
              ["Image", Image, "Create an image of "],
              ["Map", Map, "Generate a top-down map of "],
              ["Music", Music2, "Compose instrumental music for "],
            ] as const
          ).map(([label, Icon, prompt]) => (
            <button
              key={label}
              title={prompt + "…"}
              className={chip}
              onClick={() => start(prompt)}
            >
              <Icon size={16} className="text-ember" />
              {label}
            </button>
          ))
        : cinders.slice(0, 3).map((c) => (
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
