import { previewImport, readMemoryFile } from "../../lib/utils/memoryImport";
import { useCurrentNotes, findNotes } from "../../lib/queries/useCurrentNotes";
import Versions from "../shared/Versions";
import { exportFile } from "../../lib/utils/export";
import { useMemo, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Pencil, Trash2, Plus } from "lucide-react";
import {
  memories,
  memoryReview,
  memoryAudience,
  type Memory,
} from "../../lib/queries/memory";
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
  const [category, setCategory] = useState("");
  const audience = memoryAudience({ tag: category });
  const [selected, select] = useState<Memory>();
  const project = scope || null;
  const notes = useQuery({
    queryKey: ["memories", project],
    queryFn: () => memories(scope || undefined),
    gcTime: 0,
    retry: false,
  });
  const active = useCurrentNotes(notes.data);
  const rows = useMemo(
    () => active.filter((n) => n.project === project),
    [active, project],
  );
  const [query, search] = useState("");
  const [filter, show] = useState("");
  function scopeChange(next: string) {
    setScope(next);
    search("");
    show("");
  }
  const visible = findNotes(rows, query, filter);
  const matches = useMemo(
    () =>
      new Map(
        rows.map((n) => [
          n.id,
          memoryReview(n, active)
            .filter((r) => r.kind !== "Similar")
            .slice(0, 1),
        ]),
      ),
    [rows, active],
  );
  const inherited = project ? active.filter((n) => n.project === null) : [];
  const warnings = draft
    ? memoryReview(
        { id: selected?.id ?? -1, project, text: draft, tag: category },
        active,
      )
    : [];
  const used = rows.map((m) => m.text).join("\n");
  const all = rows.filter((m) => m.id !== selected?.id).map((m) => m.text);
  const length = Array.from([...all, draft?.trim() ?? ""].join("\n")).length;

  const change = useMutation({
    gcTime: 0,
    mutationFn: async (action: { tag: string; days: number } | "delete") => {
      if (action !== "delete" && Array.from(action.tag).length > 40)
        throw Error(
          "Keep the category and importance prefix within 40 characters for export.",
        );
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
      setCategory("");
      write(undefined);
    },
  });
  function reset() {
    change.reset();
    select(undefined);
    setCategory("");
    write(undefined);
  }
  const [incoming, review] = useState<
    Pick<Memory, "text" | "expires" | "tag">[]
  >([]);
  const preview = useMemo(
    () => previewImport(active, project, incoming),
    [active, project, incoming],
  );
  const transfer = useMutation({
    gcTime: 0,
    mutationFn: async (action: "merge" | "export" | File) => {
      if (action === "export") {
        return (await exportFile(
          "json",
          JSON.stringify(
            rows.map(({ text, expires, tag }) => ({ text, expires, tag })),
            null,
            2,
          ),
        ))
          ? "Memories exported."
          : "";
      }
      if (action === "merge") {
        const count = await invoke<number>("import_memories", {
          project,
          notes: preview.accepted,
        });
        review([]);
        await notes.refetch();
        return "Imported " + count + " new memories.";
      }
      review([]);
      if (action.size > 128000) throw Error("Choose a smaller JSON file.");
      review(readMemoryFile(await action.text()));
      return "";
    },
  });
  const editing = draft !== undefined;
  const error = change.error || notes.error;
  return (
    <Sheet
      title="Memories"
      description="Saved on this device for future chats."
      close={() => {
        if (!change.isPending && !transfer.isPending) close();
      }}
    >
      <fieldset
        className="space-y-4 min-w-0 text-sm"
        disabled={change.isPending || transfer.isPending}
      >
        <label className="block">
          Use in
          <select
            className={LABELED_FIELD}
            disabled={!!selected || transfer.isPending}
            value={scope}
            onChange={(e) => {
              change.reset();
              review([]);
              transfer.reset();
              scopeChange(e.target.value);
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
            ? "Project notes take priority over global notes."
            : "Global notes apply across projects."}
        </p>
        {!!inherited.length && !selected && !editing && (
          <details>
            <summary
              className="text-ember cursor-pointer"
              title="Inspect global notes available to this project"
            >
              Global notes · {inherited.length}
            </summary>
            <ul>
              {inherited.map((note) => (
                <li
                  key={note.id}
                  className="py-2 border-b border-line wrap-anywhere"
                >
                  {note.text}{" "}
                  {note.tag && (
                    <span className="text-muted text-caption">{note.tag}</span>
                  )}
                </li>
              ))}
            </ul>
            <button
              className={BUTTON + " text-ember min-h-control"}
              title="Switch to global memories across all projects"
              onClick={() => {
                review([]);
                transfer.reset();
                scopeChange("");
              }}
            >
              Manage global notes
            </button>
          </details>
        )}
        {!editing && !selected && (
          <details>
            <summary className="cursor-pointer text-ember">
              Transfer memories
            </summary>
            <p className="my-2 text-muted">
              JSON exports are unencrypted. Review notes before adding them to
              the selected scope. Expired and duplicate notes are skipped.
            </p>
            <fieldset disabled={transfer.isPending}>
              <button
                className={BUTTON}
                disabled={!rows.length}
                onClick={() => transfer.mutate("export")}
              >
                Export JSON{query || filter ? " · all notes in this set" : ""}
              </button>
              <label className="block">
                Import memory JSON
                <input
                  className={LABELED_FIELD}
                  type="file"
                  accept=".json"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) transfer.mutate(file);
                    e.target.value = "";
                  }}
                />
              </label>
              {incoming.length > 0 && (
                <div className="space-y-2 mt-2">
                  <p role="status">
                    {preview.accepted.length} new · {preview.duplicates}{" "}
                    duplicate · {preview.expired} expired · {preview.size} / 800
                    characters after import
                  </p>
                  {preview.size > 800 && (
                    <p role="alert" className="text-danger">
                      Skip notes to fit this set before reviewing conflicts.
                    </p>
                  )}
                  <button
                    type="button"
                    className={BUTTON + " text-ember min-h-control"}
                    onClick={() => review([])}
                  >
                    Discard import
                  </button>
                </div>
              )}
              {preview.staged.map(({ note: n, index: i, match }) => {
                return (
                  <div
                    key={i}
                    className="my-2 border-t border-line py-2 wrap-anywhere"
                  >
                    <p className="whitespace-pre-wrap">{n.text}</p>
                    {n.tag && <small className="text-muted">{n.tag}</small>}
                    {n.expires && (
                      <small className="block text-muted">
                        Expires{" "}
                        {new Date(n.expires * 1000).toLocaleDateString()}
                      </small>
                    )}
                    {match && (
                      <p className="text-caption text-ember">
                        {match.kind} ·{" "}
                        {match.note.id < 0
                          ? "Import · "
                          : match.note.project !== project
                            ? "Global · "
                            : ""}
                        {match.note.text}
                      </p>
                    )}
                    <button
                      className={BUTTON + " text-muted min-h-control"}
                      title="Leave this note out of the import"
                      onClick={() =>
                        review(incoming.filter((_, index) => index !== i))
                      }
                    >
                      Skip
                    </button>
                  </div>
                );
              })}
              {incoming.length > 0 && (
                <button
                  className={ACTION}
                  disabled={
                    !notes.data ||
                    preview.size > 800 ||
                    !preview.accepted.length
                  }
                  onClick={() => transfer.mutate("merge")}
                >
                  Add reviewed memories
                </button>
              )}
            </fieldset>
            {transfer.error && <p role="alert">{String(transfer.error)}</p>}
            {transfer.data && <p role="status">{transfer.data}</p>}
          </details>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {String(error)}
          </p>
        )}
        {selected && notes.data && !rows.some((n) => n.id === selected.id) ? (
          <div>
            <p role="status">This memory expired or is no longer available.</p>
            <button
              type="button"
              className={BUTTON + " text-ember min-h-control"}
              onClick={reset}
            >
              Return to memories
            </button>
          </div>
        ) : editing ? (
          <form
            key={selected?.id ?? "new"}
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (
                audience !== null &&
                !change.isPending &&
                notes.data &&
                draft.trim() &&
                length <= 800
              ) {
                const f = new FormData(e.currentTarget);
                change.mutate({
                  tag:
                    String(f.get("priority") ?? "") +
                    String(f.get("tag") ?? ""),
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
            {audience === null ? (
              <p role="alert" className="text-danger">
                Use @only followed by one assistant name. Fix the restriction
                before saving.
              </p>
            ) : audience ? (
              <p role="status" className="text-muted wrap-anywhere">
                Only for the assistant named {audience}. Earlier messages stay
                visible.
              </p>
            ) : (
              <p className="text-muted">
                <strong>@only Composer</strong> limits future use to that
                assistant. Earlier messages stay visible.
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label>
                Category
                <input
                  placeholder="@only Composer"
                  name="tag"
                  maxLength={40}
                  className={LABELED_FIELD}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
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
            <label className="block">
              Importance
              <select
                className={LABELED_FIELD}
                name="priority"
                defaultValue={selected?.tag?.match(/^(High|Low) · /)?.[0] ?? ""}
              >
                <option value="">Normal</option>
                <option value="High · ">High</option>
                <option value="Low · ">Low</option>
              </select>
            </label>
            {selected && (
              <Versions
                kind="memory"
                id={selected.id}
                current={[draft]}
                restore={write}
              />
            )}
            {warnings.length > 0 && (
              <div
                className="space-y-2 border-l-2 border-ember pl-3"
                aria-live="polite"
              >
                {warnings.map(({ note, kind }) => (
                  <div key={note.id}>
                    <p className="text-caption text-ember">
                      {kind} · {note.project === null ? "Global" : "Project"}{" "}
                      {note.tag}
                    </p>
                    <p className="wrap-anywhere">{note.text}</p>
                    {!selected &&
                      note.project === project &&
                      memoryAudience(note) ===
                        memoryAudience({ tag: category }) && (
                        <button
                          type="button"
                          className={BUTTON + " min-h-control text-ember"}
                          title="Keep this draft and review the existing note’s category and expiry before saving"
                          onClick={() => {
                            select(note);
                            setCategory(
                              note.tag?.replace(/^(High|Low) · /, "") ?? "",
                            );
                          }}
                        >
                          Update this note instead
                        </button>
                      )}
                  </div>
                ))}
              </div>
            )}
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
                disabled={
                  audience === null ||
                  !notes.data ||
                  !draft.trim() ||
                  length > 800
                }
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
                {rows.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-ember">
                      Find memories
                      {query || filter
                        ? " · " + visible.length + " of " + rows.length
                        : ""}
                    </summary>
                    <div className="grid gap-3 grid-cols-2 mt-2">
                      <label>
                        Text or category
                        <input
                          type="search"
                          value={query}
                          maxLength={120}
                          className={LABELED_FIELD}
                          onChange={(event) => search(event.target.value)}
                        />
                      </label>
                      <label>
                        Show notes
                        <select
                          className={LABELED_FIELD}
                          value={filter}
                          onChange={(event) => show(event.target.value)}
                        >
                          <option value="">All</option>
                          <option value="priority">High importance</option>
                          <option value="restricted">Assistant only</option>
                          <option value="expiring">Expire within a week</option>
                        </select>
                      </label>
                    </div>
                    {(query || filter) && (
                      <button
                        type="button"
                        className={BUTTON + " text-ember min-h-control"}
                        onClick={() => {
                          search("");
                          show("");
                        }}
                      >
                        Clear filters
                      </button>
                    )}
                  </details>
                )}
                {!!rows.length && !visible.length && (
                  <p role="status">No matching memories.</p>
                )}
                <ul className="max-h-[42dvh] overflow-y-auto">
                  {visible.map((m, i) => (
                    <li
                      className="flex items-start gap-1 border-t border-line py-2"
                      key={m.id}
                    >
                      <div className="flex-1 py-2 whitespace-pre-wrap wrap-anywhere">
                        {m.text}
                        {matches.get(m.id)?.map(({ note, kind }) => (
                          <details
                            key={note.id}
                            className="text-caption text-ember"
                          >
                            <summary
                              className="cursor-pointer"
                              title="Compare with another saved note"
                            >
                              {kind} ·{" "}
                              {note.project === null ? "Global" : "Project"}
                            </summary>
                            <p className="text-muted">
                              {note.text} {note.tag}
                            </p>
                          </details>
                        ))}
                        {memoryAudience(m) === null && (
                          <p className="text-danger text-caption">
                            Inactive · fix the assistant restriction
                          </p>
                        )}
                        {(m.tag || m.expires) && (
                          <small className="block text-muted">
                            {m.tag}{" "}
                            {m.expires
                              ? "Expires " +
                                new Date(m.expires * 1000).toLocaleDateString()
                              : ""}
                          </small>
                        )}
                      </div>
                      <button
                        className={ICON}
                        title="Edit memory"
                        aria-label={"Edit memory " + (i + 1)}
                        onClick={() => {
                          select(m);
                          setCategory(
                            m.tag?.replace(/^(High|Low) · /, "") ?? "",
                          );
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
