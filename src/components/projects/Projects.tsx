import {
  ProjectHistory,
  editProject,
  forgetProjectHistory,
} from "./EditHistory";
import { presets } from "../../lib/constants/canvas";
import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Pencil,
  FolderKanban,
  Check,
  MessagesSquare,
} from "lucide-react";
import Sheet from "../shared/Sheet";
import {
  BUTTON,
  ROW,
  ICON,
  ACTION,
  LABELED_FIELD,
  CHECKBOX,
} from "../../lib/constants/styles";
import {
  bookOptions,
  projectOptions,
  type Project,
} from "../../lib/queries/projects";
import type { Chat, ChatSummary } from "../../lib/types/chat";
import { useHistorySettings } from "../../lib/queries/useHistorySettings";
import { modelOptions, historyOptions } from "../../lib/queries/desktop";
export default function Projects({
  workspace,
  edit,
  all,
  current,
  chats,
  chat,
  open,
  move,
  close,
  draft,
}: {
  workspace: (id: string) => void;
  edit?: boolean;
  all: Project[];
  current?: Project;
  chats: ChatSummary[];
  chat?: Chat;
  open: (id?: string) => void;
  move: (id?: string) => Promise<void>;
  close: () => void;
  draft: boolean;
}) {
  const client = useQueryClient();
  const [form, set] = useState<Project | undefined>(edit ? current : undefined);
  const models = useQuery(modelOptions);
  const [removing, confirm] = useState(false);
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [target, pick] = useState<{ id?: string; showWorkspace: boolean }>();
  const books = useQuery(bookOptions);
  const canvas = useHistorySettings("canvas", true);
  const studio = useHistorySettings("studio", true);
  const [origin, capture] = useState(edit ? current : undefined);
  const existing = !!origin && origin.id === form?.id;
  const groups = Array.from(
    new Set([
      ...(books.data?.books.map((b) => b.shelf) ?? []),
      ...(form?.shelves ?? []),
    ]),
  );
  async function run(task: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  async function save() {
    if (!form) return;
    const project = {
      ...form,
      name: form.name.trim(),
      instructions: form.instructions.trim(),
    };
    if (project.name.toLowerCase() === "general chats")
      throw Error("Choose a name other than General chats.");
    if (
      all.some(
        (p) =>
          p.id !== project.id &&
          p.name.toLowerCase() === project.name.toLowerCase(),
      )
    )
      throw Error("Choose a different project name.");
    const prior = existing ? origin : undefined;
    if (prior) await editProject(client, prior, project);
    else {
      await invoke("save_project", { project });
      await client.invalidateQueries({ queryKey: projectOptions.queryKey });
    }
    if (existing || draft || chat) set(undefined);
    else open(project.id);
  }
  async function remove() {
    if (!form) return;
    await invoke("delete_project", { id: form.id });
    forgetProjectHistory(client, form.id);
    await Promise.all(
      [projectOptions, historyOptions].map((q) =>
        client.invalidateQueries({ queryKey: q.queryKey }),
      ),
    );
    if (current?.id === form.id) await move();
    else {
      set(undefined);
      confirm(false);
    }
  }
  function enter(id?: string, showWorkspace = false, confirmed = false) {
    if (draft && !confirmed && id !== current?.id)
      return pick({ id, showWorkspace });
    if (id && showWorkspace) return workspace(id);
    if (id === current?.id) return close();
    open(id);
  }
  function media(
    key: "canvas" | "studio",
    label: string,
    values: Record<number, string[]>,
  ) {
    if (!form) return;
    const names = Array.from(
      new Set([...Object.values(values).flat(), form[key]].filter(Boolean)),
    );
    return (
      <label>
        {label}
        <select
          className={LABELED_FIELD}
          value={form[key]}
          onChange={(e) => set({ ...form, [key]: e.target.value })}
        >
          <option value="">All history</option>
          {names.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
    );
  }
  function folders(items: Project[], depth: number): React.ReactNode {
    const groups = new Map<string, Project[]>();
    for (const p of items) {
      const parts =
        p.workspace?.folder
          ?.split("/")
          .map((s) => s.trim())
          .filter(Boolean) ?? [];
      const name =
        (depth >= 5 ? parts.slice(depth).join("/") : parts[depth]) ?? "";
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name)!.push(p);
    }
    return [...groups.keys()].sort().map((name) =>
      name ? (
        <details key={name} open className="mt-2 pl-2">
          <summary className="cursor-pointer text-ember wrap-anywhere">
            {name}
          </summary>
          {depth >= 5
            ? groups.get(name)!.map(row)
            : folders(groups.get(name)!, depth + 1)}
        </details>
      ) : (
        groups.get(name)!.map(row)
      ),
    );
  }
  function row(p?: Project) {
    const count = chats.filter((c) => c.project === p?.id).length;
    const name = p?.name ?? "General chats";
    return (
      <div
        key={p?.id ?? "general"}
        className="flex flex-wrap items-center gap-1 border-b border-line py-1"
      >
        <button
          className={ROW + " min-w-0 flex-[1_1_10rem] text-left py-2"}
          aria-label={name}
          aria-current={p?.id === current?.id}
          onClick={() => enter(p?.id)}
        >
          {p ? (
            <FolderKanban className="shrink-0 text-ember" size={18} />
          ) : (
            <MessagesSquare size={18} />
          )}
          <span className="min-w-0 flex-1 truncate">
            {p?.workspace?.icon} {name}
            <span className="block text-caption text-muted">
              {p?.workspace?.folder && p.workspace.folder + " · "}
              {count} {count === 1 ? "chat" : "chats"}
              {p?.shelves.length ? " · " + p.shelves.join(", ") : ""}
            </span>
          </span>
          {p?.id === current?.id && <Check size={16} aria-label="Current" />}
        </button>
        {p && (
          <button
            className={BUTTON + " text-ember min-h-control"}
            aria-label={"Open workspace for " + name}
            onClick={() => enter(p.id, true)}
          >
            Open workspace
          </button>
        )}
        {chat && current?.id !== p?.id && (
          <button
            className={BUTTON + " text-ember px-2"}
            aria-label={"Move chat to " + name}
            onClick={() => run(() => move(p?.id))}
          >
            Move chat
          </button>
        )}
        {p && <ProjectHistory project={p} disabled={busy} />}
        {p && (
          <button
            className={ICON}
            aria-label={"Edit " + name}
            onClick={() => {
              capture(p);
              set(p);
              confirm(false);
              fail("");
            }}
          >
            <Pencil size={16} />
          </button>
        )}
      </div>
    );
  }
  return (
    <Sheet
      title={form ? (existing ? "Edit project" : "New project") : "Projects"}
      description={
        form
          ? "Every chat in this project shares its instructions and linked documents."
          : "Choose a name for chats or Open workspace for scenes, notes and workflows. Create a project to get started."
      }
      close={() => {
        if (!busy) close();
      }}
    >
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <fieldset disabled={busy} className="min-w-0 text-sm">
        {!form && target === undefined && (
          <button
            className={BUTTON + " text-ember"}
            onClick={() =>
              run(async () => {
                const name = await invoke<string | null>("project_file", {
                  id: null,
                  duplicate: false,
                });
                if (name) await client.invalidateQueries();
              })
            }
          >
            Import project as copy
          </button>
        )}
        {target !== undefined ? (
          <div>
            <p>
              Your draft will be here when you return. Unsent attachments stay
              available until you quit.
            </p>
            <div className="mt-4 flex gap-4">
              <button
                className={ACTION}
                onClick={() => enter(target.id, target.showWorkspace, true)}
              >
                Switch project
              </button>
              <button className={BUTTON} onClick={() => pick(undefined)}>
                Cancel
              </button>
            </div>
          </div>
        ) : form ? (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!removing && form.name.trim()) void run(save);
            }}
          >
            <label className="block">
              Project name
              <input
                autoFocus
                className={LABELED_FIELD}
                maxLength={70}
                value={form.name}
                onChange={(e) => set({ ...form, name: e.target.value })}
                placeholder="Ember Coast"
              />
            </label>
            <label className="block">
              Shared instructions
              <textarea
                maxLength={1200}
                className={LABELED_FIELD}
                value={form.instructions}
                onChange={(e) => set({ ...form, instructions: e.target.value })}
                placeholder="Keep the story consistent with my campaign notes."
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                Project icon
                <input
                  className={LABELED_FIELD}
                  maxLength={8}
                  value={form.workspace?.icon ?? ""}
                  onChange={(e) =>
                    set({
                      ...form,
                      workspace: { ...form.workspace, icon: e.target.value },
                    })
                  }
                />
              </label>
              <label>
                Folder path
                <input
                  className={LABELED_FIELD}
                  placeholder="Writing / Drafts"
                  maxLength={180}
                  value={form.workspace?.folder ?? ""}
                  onChange={(e) =>
                    set({
                      ...form,
                      workspace: { ...form.workspace, folder: e.target.value },
                    })
                  }
                />
              </label>
              <label>
                Canvas style
                <select
                  className={LABELED_FIELD}
                  value={form.workspace?.style ?? ""}
                  onChange={(e) =>
                    set({
                      ...form,
                      workspace: { ...form.workspace, style: e.target.value },
                    })
                  }
                >
                  <option value="">Default</option>
                  {presets.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </select>
              </label>
              <label>
                Studio default
                <select
                  className={LABELED_FIELD}
                  value={form.workspace?.kind ?? ""}
                  onChange={(e) =>
                    set({
                      ...form,
                      workspace: {
                        ...form.workspace,
                        kind: e.target.value as "music" | "sfx" | "",
                      },
                    })
                  }
                >
                  <option value="">Default</option>
                  <option value="music">Music</option>
                  <option value="sfx">Sound effects</option>
                </select>
              </label>
            </div>
            <label className="block">
              Project model
              <select
                className={LABELED_FIELD}
                value={form.model ?? ""}
                onChange={(e) => set({ ...form, model: e.target.value })}
              >
                <option value="">Use general selection</option>
                {form.model &&
                  !models.data?.some((m) => m.id === form.model) && (
                    <option value={form.model}>
                      Unavailable · using general selection
                    </option>
                  )}
                {models.data?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              Workspace notes
              <textarea
                className={LABELED_FIELD}
                value={form.notes ?? ""}
                maxLength={12000}
                onChange={(e) => set({ ...form, notes: e.target.value })}
              />
            </label>
            <label className="block">
              Saved prompts (one per line)
              <textarea
                className={LABELED_FIELD}
                maxLength={6000}
                value={form.prompts ?? ""}
                onChange={(e) => set({ ...form, prompts: e.target.value })}
              />
            </label>
            <p className="text-caption text-muted">
              Notes and prompts stay in the workspace until you insert them into
              chat.
            </p>
            <fieldset>
              <legend>Library collections</legend>
              {groups.length ? (
                <div className="max-h-32 overflow-auto">
                  {groups.map((n) => (
                    <label
                      key={n}
                      className="flex items-center gap-2 min-h-control wrap-anywhere"
                    >
                      <input
                        type="checkbox"
                        className={CHECKBOX}
                        checked={form.shelves.includes(n)}
                        onChange={(e) =>
                          set({
                            ...form,
                            shelves: e.target.checked
                              ? [...form.shelves, n]
                              : form.shelves.filter((s) => s !== n),
                          })
                        }
                      />
                      {n}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="mt-1 text-caption text-muted">
                  Add files in Library, then link a collection here.
                </p>
              )}
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              {media("canvas", "Canvas collection", canvas.groups)}
              {media("studio", "Studio collection", studio.groups)}
            </div>
            <p className="text-caption text-muted">
              Choose a collection of favourites to show first in each history.
            </p>
            {(books.error || canvas.error || studio.error) && (
              <p role="alert">Some collections could not load.</p>
            )}
            {removing ? (
              <div>
                <p>
                  Move these chats to General chats and delete this project’s
                  notes, prompts and memories? Documents, images and recordings
                  stay in place.
                </p>
                <div className="mt-3 flex gap-4">
                  <button
                    type="button"
                    className={BUTTON + " text-danger"}
                    onClick={() => run(remove)}
                  >
                    Delete project
                  </button>
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={() => confirm(false)}
                  >
                    Keep project
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-4">
                {existing && (
                  <button
                    type="button"
                    className={BUTTON}
                    onClick={() =>
                      set({
                        ...form,
                        id: crypto.randomUUID(),
                        name: (form.name + " copy").slice(0, 70),
                        board: [],
                        workspace: { ...form.workspace, cover: undefined },
                      })
                    }
                  >
                    Use as template
                  </button>
                )}
                {existing && (
                  <button
                    type="button"
                    className={BUTTON + " text-danger"}
                    onClick={() => confirm(true)}
                  >
                    Delete
                  </button>
                )}
                <button
                  type="button"
                  className={BUTTON + " ml-auto"}
                  onClick={() => {
                    set(undefined);
                    fail("");
                  }}
                >
                  Cancel
                </button>
                <button className={ACTION} disabled={!form.name.trim()}>
                  {existing ? "Save changes" : "Create project"}
                </button>
              </div>
            )}
          </form>
        ) : (
          <>
            {row()}
            {folders(all, 0)}
            <button
              className={BUTTON + " mt-4 text-ember min-h-control"}
              onClick={() => {
                capture(undefined);
                set({
                  id: crypto.randomUUID(),
                  name: "",
                  instructions: "",
                  shelves: [],
                  canvas: "",
                  studio: "",
                });
                confirm(false);
              }}
            >
              <Plus size={16} />
              New project
            </button>
          </>
        )}
      </fieldset>
    </Sheet>
  );
}
