import { editProject, ProjectHistory } from "../projects/EditHistory";
import { DetachNotes, useDetached } from "../projects/DetachNotes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { FilePlus2, Pencil } from "lucide-react";
import {
  ACTION,
  BUTTON,
  ICON,
  LABELED_FIELD,
  ROW,
} from "../../lib/constants/styles";
import { type Project, type Page } from "../../lib/queries/projects";
import { useRecord } from "../../lib/queries/work";

type Draft = { page: Page; original?: Page };
export default function ShelfNotes({
  project,
  busy,
  add,
}: {
  project: Project;
  busy: boolean;
  add: (s: string) => void;
}) {
  const client = useQueryClient();
  const detached = useDetached(project.id);
  const {
    value: draft,
    set,
    ready,
    error,
  } = useRecord<Draft | null>(project.id, "shelf-note-draft", null);
  const pages = project.workspace?.pages ?? [];
  const notes = { id: "", title: "Project notes", text: project.notes ?? "" };
  const save = useMutation({
    mutationFn: async ({ page, original }: Draft) => {
      const current = (await invoke<Project[]>("load_projects")).find(
        (p) => p.id === project.id,
      );
      if (!current) throw Error("Project unavailable.");
      const list = current.workspace?.pages ?? [];
      const latest = page.id
        ? list.find((p) => p.id === page.id)
        : { ...notes, text: current.notes ?? "" };
      if (latest?.text !== original?.text || latest?.title !== original?.title)
        throw Error(
          "This note changed elsewhere. Save your changes as a new page.",
        );
      const next = page.id
        ? {
            ...current,
            workspace: {
              ...current.workspace,
              pages: original
                ? list.map((p) => (p.id === page.id ? page : p))
                : [page, ...list],
            },
          }
        : { ...current, notes: page.text };
      await editProject(client, current, next);
    },
    onSuccess: () => set(null),
  });
  const start = (page: Page) => {
    save.reset();
    set({ page, original: page });
  };
  const row = (text: string, title: string, key: string, page?: Page) => (
    <div key={key} className="flex items-center gap-1">
      <button
        draggable
        title="Click or drag into chat"
        className={ROW + " flex-1 min-w-0 text-left"}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "copy";
          e.dataTransfer.setData("text/plain", text);
        }}
        onClick={() => add(text)}
      >
        <span className="line-clamp-2">{title}</span>
      </button>
      {page && (
        <button
          className={ICON}
          aria-label={"Edit page " + page.title}
          title="Edit page"
          onClick={() => start(page)}
          disabled={detached || !!draft || !ready || busy}
        >
          <Pencil size={15} />
        </button>
      )}
    </div>
  );
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {draft ? (
        <fieldset
          disabled={detached || busy || save.isPending}
          className="rounded-xl bg-sidebar p-3 space-y-3"
        >
          {draft.page.id && (
            <label className="block">
              Page title
              <input
                className={LABELED_FIELD}
                maxLength={100}
                value={draft.page.title}
                onChange={(e) =>
                  set({
                    ...draft,
                    page: { ...draft.page, title: e.target.value },
                  })
                }
              />
            </label>
          )}
          <label className="block">
            {draft.page.id ? "Page text" : "Project notes"}
            <textarea
              className={LABELED_FIELD}
              maxLength={20000}
              value={draft.page.text}
              onChange={(e) =>
                set({ ...draft, page: { ...draft.page, text: e.target.value } })
              }
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              className={ACTION}
              disabled={!draft.page.title.trim()}
              onClick={() => save.mutate(draft)}
            >
              Save note
            </button>
            <button className={BUTTON} onClick={() => set(null)}>
              Discard draft
            </button>
          </div>
          {save.error && (
            <>
              <p role="alert">{String(save.error)}</p>
              <button
                className={ROW}
                disabled={!draft.page.title.trim()}
                onClick={() =>
                  save.mutate({
                    page: { ...draft.page, id: crypto.randomUUID() },
                  })
                }
              >
                Save as new page
              </button>
            </>
          )}
        </fieldset>
      ) : (
        <div className="flex flex-wrap gap-3 text-ember">
          <DetachNotes id={project.id} />
          <ProjectHistory project={project} disabled={busy || detached} />
          <button
            className={BUTTON + " min-h-control"}
            disabled={detached || busy || !ready}
            onClick={() => start(notes)}
          >
            <Pencil size={16} /> Edit project notes
          </button>
          <button
            className={BUTTON + " min-h-control"}
            disabled={detached || busy || !ready}
            onClick={() => {
              save.reset();
              set({ page: { id: crypto.randomUUID(), title: "", text: "" } });
            }}
          >
            <FilePlus2 size={16} />
            New page
          </button>
        </div>
      )}
      {notes.text && row(notes.text, notes.text, "notes")}
      {project.prompts
        ?.split("\n")
        .map((s, i) => (s.trim() ? row(s, s, "prompt" + i) : null))}
      {pages.map((page) => row(page.text, page.title, page.id, page))}
    </>
  );
}
