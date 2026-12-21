import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Pencil, Trash2, Plus } from "lucide-react";
import { memories, type Memory } from "../../lib/queries/memory";
import type { Project } from "../../lib/queries/projects";
import Sheet from "../shared/Sheet";
import {
  ICON,
  ACTION,
  BUTTON,
  LABELED_FIELD,
} from "../../lib/constants/styles";
export default function Memories({
  projects,
  current,
  initial,
  close,
}: {
  projects: Project[];
  current?: Project;
  initial?: string;
  close: () => void;
}) {
  const [scope, setScope] = useState(current?.id ?? "");
  const [draft, write] = useState(initial);
  const [selected, select] = useState<Memory>();
  const project = scope || null;
  const notes = useQuery({
    queryKey: ["memories", project],
    queryFn: () => memories(scope || undefined),
    gcTime: 0,
    retry: false,
  });
  const rows = (notes.data ?? []).filter((m) => m.project === project);
  const used = rows.map((m) => m.text).join("\n");
  const all = rows.filter((m) => m.id !== selected?.id).map((m) => m.text);
  const length = Array.from([...all, draft?.trim() ?? ""].join("\n")).length;

  const change = useMutation({
    mutationFn: async (action: { tag: string; days: number } | "delete") => {
      if (action === "delete")
        await invoke("delete_memory", { project, id: selected!.id });
      else
        await invoke("save_memory", {
          project,
          id: selected?.id ?? null,
          text: draft!.trim(),
          ...action,
        });
    },
    onSuccess: async () => {
      await notes.refetch();
      select(undefined);
      write(undefined);
    },
  });
  function reset() {
    change.reset();
    select(undefined);
    write(undefined);
  }
  const editing = draft !== undefined;
  const error = change.error || notes.error;
  return (
    <Sheet
      title="Memories"
      description="Only notes you save here are added to future chat prompts. They stay on this device."
      close={() => {
        if (!change.isPending) close();
      }}
    >
      <fieldset
        className="space-y-4 min-w-0 text-sm"
        disabled={change.isPending}
      >
        <label className="block">
          Use in
          <select
            className={LABELED_FIELD}
            disabled={!!selected}
            value={scope}
            onChange={(e) => {
              change.reset();
              setScope(e.target.value);
            }}
          >
            <option value="">Global · All chats</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                Project · {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-caption text-muted">
          {scope
            ? "Only chats in this project use these notes. Global memories still apply."
            : "These notes apply to general chats and every project."}
        </p>
        {error && (
          <p role="alert" className="text-danger">
            {String(error)}
          </p>
        )}
        {editing ? (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                !change.isPending &&
                notes.data &&
                draft.trim() &&
                length <= 800
              ) {
                const f = new FormData(e.currentTarget);
                change.mutate({
                  tag: String(f.get("tag") ?? ""),
                  days: Number(f.get("days")),
                });
              }
            }}
          >
            <label className="block">
              Memory
              <textarea
                autoFocus
                value={draft}
                className={LABELED_FIELD}
                placeholder={
                  scope
                    ? "The party is travelling north on foot."
                    : "I prefer metric units and short examples."
                }
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Category
                <input
                  name="tag"
                  maxLength={40}
                  className={LABELED_FIELD}
                  defaultValue={selected?.tag ?? ""}
                />
              </label>
              <label>
                Expires after
                <select
                  name="days"
                  defaultValue={
                    selected?.expires
                      ? Math.max(
                          1,
                          Math.ceil(
                            (selected.expires - Date.now() / 1000) / 86400,
                          ),
                        )
                      : 0
                  }
                  className={LABELED_FIELD}
                >
                  {Array.from(
                    new Set([
                      0,
                      1,
                      7,
                      30,
                      90,
                      ...(selected?.expires
                        ? [
                            Math.max(
                              1,
                              Math.ceil(
                                (selected.expires - Date.now() / 1000) / 86400,
                              ),
                            ),
                          ]
                        : []),
                    ]),
                  ).map((n) => (
                    <option key={n} value={n}>
                      {n ? n + " days" : "Never"}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {all
              .filter((t) => {
                const words = t
                  .toLowerCase()
                  .split(/\s+/)
                  .filter((w) => w.length > 3);
                return (
                  words.length &&
                  words.filter((w) => draft.toLowerCase().includes(w)).length >=
                    words.length * 0.6
                );
              })
              .map((t, i) => (
                <p key={i} className="text-ember">
                  Review a similar memory for conflicts · {t}
                </p>
              ))}
            <p className={length > 800 ? "text-danger" : "text-muted"}>
              {length} / 800 characters in this set
              {length > 800 ? " · Shorten the note to save it." : ""}
            </p>
            <div className="flex items-center justify-end gap-4">
              <button className={BUTTON} type="button" onClick={reset}>
                Cancel
              </button>
              <button
                className={ACTION}
                disabled={!notes.data || !draft.trim() || length > 800}
              >
                {selected ? "Save changes" : "Save memory"}
              </button>
            </div>
          </form>
        ) : selected ? (
          <div className="space-y-3">
            <p className="whitespace-pre-wrap wrap-anywhere">{selected.text}</p>
            <p className="text-muted">
              Delete this memory? Earlier messages that mention it will stay in
              chat history.
            </p>
            <div className="flex justify-end gap-4">
              <button className={BUTTON} onClick={reset}>
                Cancel
              </button>
              <button
                className={BUTTON + " text-danger min-h-control"}
                onClick={() => change.mutate("delete")}
              >
                Delete memory
              </button>
            </div>
          </div>
        ) : (
          <>
            {notes.isPending && <p role="status">Loading memories…</p>}
            {notes.data && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-caption text-muted">
                    {Array.from(used).length} / 800 characters
                  </span>
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => write("")}
                  >
                    <Plus size={16} />
                    New memory
                  </button>
                </div>
                {!rows.length && (
                  <p className="border-t border-line pt-4 text-muted">
                    No memories here yet. Save a preference or a detail you
                    often repeat.
                  </p>
                )}
                <ul className="max-h-[42dvh] overflow-y-auto">
                  {rows.map((m, i) => (
                    <li
                      className="flex items-start gap-1 border-t border-line py-2"
                      key={m.id}
                    >
                      <span className="flex-1 py-2 whitespace-pre-wrap wrap-anywhere">
                        {m.text}
                        {(m.tag || m.expires) && (
                          <small className="block text-muted">
                            {m.tag}{" "}
                            {m.expires
                              ? "Expires " +
                                new Date(m.expires * 1000).toLocaleDateString()
                              : ""}
                          </small>
                        )}
                      </span>
                      <button
                        className={ICON}
                        title="Edit memory"
                        aria-label={"Edit memory " + (i + 1)}
                        onClick={() => {
                          select(m);
                          write(m.text);
                        }}
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        className={ICON}
                        title="Delete memory"
                        aria-label={"Delete memory " + (i + 1)}
                        onClick={() => select(m)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
      </fieldset>
    </Sheet>
  );
}
