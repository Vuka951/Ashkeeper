import { boardLink } from "../chat/shelfDrag";
import { editProject } from "./EditHistory";
import { MediaTargets, mediaDrag } from "../chat/MediaDrag";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import Markdown from "react-markdown";
import { invoke } from "@tauri-apps/api/core";
import {
  type Project,
  type Page,
  type Space,
} from "../../lib/queries/projects";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";

export default function Notebook({
  locked = false,
  onEditing,
  p,
  images,
  audio,
  insert,
  match,
}: {
  locked?: boolean;
  onEditing: (value: boolean) => void;
  match: (s: string) => boolean;
  p: Project;
  images: Artwork[];
  audio: RecordTake[];
  insert: (s: string) => void;
}) {
  const space = p.workspace ?? {},
    pages = space.pages ?? [];
  const [draft, set] = useState<Page>(),
    [preview, show] = useState(false);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (change: Space) => {
      await editProject(client, p, {
        ...p,
        workspace: { ...space, ...change },
      });
    },
    onSuccess: () => {
      set(undefined);
      show(false);
    },
  });
  const editing = !!draft || save.isPending;
  useEffect(() => {
    onEditing(editing);
    return () => onEditing(false);
  }, [editing, onEditing]);
  const pin = useMutation({
    mutationFn: async (link: string) =>
      editProject(client, p, { ...p, board: [...(p.board ?? []), link] }),
  });
  const transfer = useMutation({
    mutationFn: (duplicate: boolean) =>
      invoke<string | null>("project_file", { id: p.id, duplicate }),
    onSuccess: async (_, duplicate) => {
      if (duplicate) await client.invalidateQueries();
    },
  });
  const cover = images.find((i) => i.id === space.cover);
  const events = [
    ...images.map((i) => ({ at: i.created, title: i.request.description })),
    ...audio.map((t) => ({ at: t.created, title: t.prompt })),
  ].sort((a, b) => b.at - a.at);
  const notebook = (
    <div className="mt-3 space-y-3 text-sm">
      {cover && (
        <div className="relative overflow-hidden rounded-xl">
          <img
            className="h-36 w-full object-cover"
            alt="Project cover"
            {...mediaDrag(cover, "Drag project cover to chat or Canvas")}
            src={"data:image/png;base64," + cover.thumbnail}
          />
          <span className="absolute bottom-3 left-4 rounded-lg bg-sidebar p-2 text-xl">
            {space.icon} {p.name}
          </span>
        </div>
      )}
      <details>
        <summary className="cursor-pointer text-ember">
          Project files and activity
        </summary>
        <fieldset
          className="mt-3 space-y-3"
          disabled={save.isPending || !!draft || transfer.isPending}
        >
          <label className="block">
            Cover image
            <select
              className={LABELED_FIELD}
              value={cover?.id ?? ""}
              onChange={(e) =>
                save.mutate({ cover: +e.target.value || undefined })
              }
            >
              <option value="">None</option>
              {images.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.request.description}
                </option>
              ))}
            </select>
          </label>
          <p className="text-muted">
            Project files contain chats, memories, notes, scene and sketch
            collections, linked indexed collections and media. Exports are
            unencrypted. Keep your original documents separately.
          </p>
          <div className="flex flex-wrap gap-4">
            <button className={BUTTON} onClick={() => transfer.mutate(false)}>
              Export project
            </button>
            <button className={BUTTON} onClick={() => transfer.mutate(true)}>
              Duplicate project
            </button>
          </div>
          {transfer.data && <p role="status">{transfer.data}</p>}
          <h3>Recent creations</h3>
          {events.slice(0, 12).map((e, i) => (
            <p key={i} className="truncate">
              <time className="text-muted">
                {new Date(e.at).toLocaleDateString()}
              </time>{" "}
              · {e.title}
            </p>
          ))}
        </fieldset>
      </details>
      <div className="flex items-center justify-between">
        <strong>Notebook · {pages.length}</strong>
        <button
          className={BUTTON + " text-ember"}
          disabled={!!draft}
          onClick={() => set({ id: crypto.randomUUID(), title: "", text: "" })}
        >
          New note
        </button>
      </div>
      {pages
        .filter((n) => match(n.title + " " + n.text))
        .map((page) => (
          <div key={page.id} className="flex items-center gap-3">
            <button
              className={BUTTON + " min-w-0 flex-1 justify-start!"}
              disabled={!!draft}
              onClick={() => {
                set(page);
                show(true);
              }}
            >
              <span className="truncate">{page.title}</span>
            </button>
            <button className={BUTTON} onClick={() => insert(page.text)}>
              Insert
            </button>
          </div>
        ))}
      {draft && (
        <fieldset
          disabled={save.isPending}
          className="grid gap-3 rounded-lg bg-sidebar p-3"
        >
          <label>
            Note title
            <input
              className={LABELED_FIELD}
              maxLength={100}
              value={draft.title}
              onChange={(e) => set({ ...draft, title: e.target.value })}
            />
          </label>
          {preview ? (
            <div className="max-h-60 overflow-auto whitespace-pre-wrap wrap-anywhere [&_h1]:text-xl [&_h2]:text-lg [&_ul]:list-inside [&_ul]:list-disc">
              <Markdown
                skipHtml
                components={{
                  img: () => null,
                  a: ({ children }) => <span>{children}</span>,
                }}
              >
                {draft.text}
              </Markdown>
            </div>
          ) : (
            <label>
              Markdown
              <textarea
                className={LABELED_FIELD}
                value={draft.text}
                maxLength={20000}
                onChange={(e) => set({ ...draft, text: e.target.value })}
              />
            </label>
          )}
          <div className="flex flex-wrap gap-4">
            <button
              className={ACTION}
              disabled={!draft.title.trim()}
              onClick={() =>
                save.mutate({
                  pages: [draft, ...pages.filter((n) => n.id !== draft.id)],
                })
              }
            >
              Save note
            </button>
            <button className={BUTTON} onClick={() => show(!preview)}>
              {preview ? "Edit Markdown" : "Preview note"}
            </button>
            <button
              className={BUTTON}
              onClick={() => {
                set(undefined);
                show(false);
              }}
            >
              Cancel
            </button>
            {pages.some((n) => n.id === draft.id) && (
              <button
                className={BUTTON + " text-danger"}
                onClick={() => {
                  if (window.confirm("Delete this note?"))
                    save.mutate({
                      pages: pages.filter((n) => n.id !== draft.id),
                    });
                }}
              >
                Delete note
              </button>
            )}
          </div>
        </fieldset>
      )}
      {(save.error || transfer.error) && (
        <p role="alert">{String(save.error || transfer.error)}</p>
      )}
    </div>
  );
  return (
    <>
      {pin.error && <p role="alert">{String(pin.error)}</p>}
      {!locked &&
        !draft &&
        !pin.isPending &&
        !save.isPending &&
        !transfer.isPending && (
          <MediaTargets
            position="top-48"
            choices={(asset) => {
              const id = boardLink(asset, images, audio, p.board ?? []);
              const links = id
                ? [{ label: "Pin to board", apply: () => pin.mutate(id) }]
                : [];
              return "request" in asset &&
                asset.id !== cover?.id &&
                images.some(
                  (i) =>
                    i.id === asset.id && i.request.seed === asset.request.seed,
                )
                ? [
                    {
                      label: cover
                        ? "Replace project cover"
                        : "Set project cover",
                      apply: () => save.mutate({ cover: asset.id }),
                    },
                    ...links,
                  ]
                : links;
            }}
          />
        )}
      {notebook}
    </>
  );
}
