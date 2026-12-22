import Hearth from "../shared/Hearth";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BUTTON, ROW } from "../../lib/constants/styles";
import {
  memories,
  conflictOptions,
  type Memory,
} from "../../lib/queries/memory";
export default function ConflictChoices({
  project,
  assistant,
  pairs,
  excluded,
  busy,
  choose,
  manage,
}: {
  project?: string;
  assistant?: string;
  pairs: string[];
  excluded: number[];
  busy: boolean;
  choose: (omit: Memory, keep: Memory, assistant?: string) => Promise<boolean>;
  manage: () => void;
}) {
  const [saving, wait] = useState(false);
  const [saved, confirm] = useState(false);
  const [show, toggle] = useState(false);
  const query = useQuery({
    queryKey: ["memories", project ?? null],
    queryFn: () => memories(project),
    enabled: show,
    staleTime: 0,
    refetchInterval: show ? 30000 : false,
  });
  const options =
    show && query.data
      ? conflictOptions(query.data, project, assistant, pairs, excluded)
      : [];
  return (
    <div className="text-sm space-y-1">
      <button
        className={BUTTON + " text-ember min-h-control"}
        disabled={busy}
        aria-expanded={show}
        onClick={() => toggle(!show)}
      >
        Review conflicting memories
      </button>
      {show && (
        <div className="rounded-xl border border-edge p-3 space-y-2">
          {saved && !saving && (
            <p role="status" className="text-ember">
              I’ll use your choice in this chat.
            </p>
          )}
          {saving ? (
            <div role="status" className="flex items-center gap-2">
              <span className="avatar-scene">
                <Hearth compact activity="write" />
              </span>
              Saving choice…
            </div>
          ) : query.isPending ? (
            <span role="status">Checking…</span>
          ) : query.error ? (
            <p role="alert">Could not load notes.</p>
          ) : !options.length ? (
            saved ? null : (
              <span role="status">No remaining conflicts for this chat.</span>
            )
          ) : (
            <>
              <p>
                Choose which note to use in future replies here. Both stay
                saved.
              </p>
              {options.map((pair) => (
                <div
                  role="group"
                  aria-label="Choose a memory"
                  key={pair.map((m) => m.id).join("-")}
                  className="bg-sidebar divide-y divide-edge rounded-lg"
                >
                  {pair.map((note, i) => (
                    <button
                      key={note.id}
                      title="Use this note in this chat"
                      className={ROW + " text-left wrap-anywhere"}
                      disabled={busy}
                      onClick={async () => {
                        wait(true);
                        confirm(await choose(pair[1 - i], note, assistant));
                        wait(false);
                      }}
                    >
                      {note.text}
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}
          <button
            className={BUTTON + " min-h-control text-ember"}
            disabled={busy}
            onClick={manage}
          >
            Manage memories
          </button>
        </div>
      )}
    </div>
  );
}
