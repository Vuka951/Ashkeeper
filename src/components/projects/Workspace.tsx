import ProjectTasks from "./ProjectTasks";
import { boardDrag } from "./boardDrag";
import { ProjectHistory } from "./EditHistory";
import { DetachNotes, useDetached } from "./DetachNotes";
import { mediaDrag, ToolDrop, type MediaTools } from "../chat/MediaDrag";
import Workflow from "./Workflow";
import World from "./World";
import Graph from "./Graph";
import Notebook from "./Notebook";
import Board from "./Board";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { bookOptions, type Project } from "../../lib/queries/projects";
import type { ChatSummary, Panel } from "../../lib/types/chat";
import { useHistorySettings } from "../../lib/queries/useHistorySettings";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import { memories } from "../../lib/queries/memory";
import { ROW, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import Sheet from "../shared/Sheet";
import Reader from "../library/Reader";

export function Recording({ take }: { take: RecordTake }) {
  const [play, start] = useState(false);
  const audio = useQuery({
    queryKey: ["workspace-audio", take.id],
    enabled: play,
    gcTime: 0,
    queryFn: () => invoke<ArrayBuffer>("studio_audio", { id: take.id }),
  });
  const [url, set] = useState("");
  useEffect(() => {
    if (!audio.data) return;
    const u = URL.createObjectURL(
      new Blob([audio.data], { type: "audio/wav" }),
    );
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [audio.data]);
  return (
    <div>
      <button className={ROW + " w-full text-left"} onClick={() => start(true)}>
        Preview · {take.prompt}
      </button>
      {audio.error && <p role="alert">{String(audio.error)}</p>}
      {url && <audio className="w-full" controls src={url} />}
    </div>
  );
}
export default function Workspace({
  pin,
  project: p,
  tools,
  chats,
  open,
  load,
  insert,
  close,
}: {
  tools?: MediaTools;
  pin: () => void;
  project: Project;
  chats: ChatSummary[];
  open: (panel: Panel) => void;
  load: (c: ChatSummary) => void;
  insert: (s: string) => void;
  close: () => void;
}) {
  const [editing, onEditing] = useState(false);
  const detached = useDetached(p.id);
  const [book, read] = useState<number>();
  const library = useQuery(bookOptions);
  const docs =
    library.data?.books.filter((b) => p.shelves.includes(b.shelf)) ?? [];
  const memory = useQuery({
    queryKey: ["workspace-memory", p.id],
    queryFn: () => memories(p.id),
    staleTime: 0,
  });
  const canvas = useHistorySettings("canvas", !!p.canvas),
    studio = useHistorySettings("studio", !!p.studio);
  const images = useQuery({
    queryKey: ["workspace-images"],
    enabled: true,
    staleTime: 0,
    queryFn: () => invoke<Artwork[]>("canvas_history"),
  });
  const audio = useQuery({
    queryKey: ["studio-history"],
    enabled: true,
    staleTime: 0,
    queryFn: () => invoke<RecordTake[]>("studio_history"),
  });
  const [query, filter] = useState("");
  const match = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const error =
    library.error ||
    memory.error ||
    canvas.error ||
    studio.error ||
    images.error ||
    audio.error;
  return (
    <Sheet title={p.name} description="Project workspace" wide close={close}>
      <ToolDrop tools={tools} />
      {book != null && <Reader book={book} close={() => read(undefined)} />}
      <div className="flex flex-wrap gap-4 text-ember">
        <button className={BUTTON} onClick={pin}>
          Beside chat
        </button>
        <DetachNotes id={p.id} />
        <ProjectHistory settings project={p} disabled={detached || editing} />
        <button
          className={BUTTON}
          disabled={detached}
          title={
            detached
              ? "Close the separate workspace window to edit workspace settings"
              : undefined
          }
          onClick={() => open("edit-project")}
        >
          Edit workspace
        </button>
        <button className={BUTTON} onClick={() => open("projects")}>
          Switch project
        </button>
        <button className={BUTTON} onClick={() => open("memories")}>
          Manage memories
        </button>
      </div>
      <label className="block my-3 text-sm">
        Search project
        <input
          className={LABELED_FIELD}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </label>
      <ProjectTasks
        key={"tasks:" + p.id}
        insert={insert}
        scope={p.id}
        match={match}
        chats={chats}
        load={load}
      />
      <World
        key={"world:" + p.id}
        p={p}
        docs={docs}
        read={read}
        insert={insert}
        images={(images.data ?? []).filter(
          (i) =>
            i.request.project === p.id ||
            canvas.groups[i.id]?.includes(p.canvas),
        )}
        audio={(audio.data ?? []).filter(
          (t) => t.project === p.id || studio.groups[t.id]?.includes(p.studio),
        )}
      />
      <Workflow key={"workflow:" + p.id} p={p} insert={insert} />
      <fieldset className="min-w-0" disabled={detached}>
        <Notebook
          locked={detached || !tools}
          onEditing={onEditing}
          key={p.id}
          p={p}
          match={match}
          images={(images.data ?? []).filter(
            (i) =>
              i.request.project === p.id ||
              canvas.groups[i.id]?.includes(p.canvas),
          )}
          audio={(audio.data ?? []).filter(
            (t) =>
              t.project === p.id || studio.groups[t.id]?.includes(p.studio),
          )}
          insert={insert}
        />
        <Graph key={"graph:" + p.id} p={p} />
        <Board
          key={"board:" + p.id}
          project={p}
          cards={[
            ...(p.notes
              ? [{ id: "notes", kind: "Notes", title: p.notes }]
              : []),
            ...(p.prompts ?? "")
              .split("\n")
              .filter(Boolean)
              .map((t) => ({
                id: "prompt:" + t,
                kind: "Prompt",
                title: t,
                body: (
                  <button className={BUTTON} onClick={() => insert(t)}>
                    Insert
                  </button>
                ),
              })),
            ...docs.map((d) => ({
              id: "doc:" + d.id,
              title: d.name,
              kind: "Document",
              body: (
                <button className={BUTTON} onClick={() => read(d.id)}>
                  Read
                </button>
              ),
            })),
            ...chats.map((c) => ({
              id: "chat:" + c.id,
              title: c.title,
              kind: "Chat",
              body: (
                <button className={BUTTON} onClick={() => load(c)}>
                  Open chat
                </button>
              ),
            })),
            ...(images.data ?? [])
              .filter(
                (i) =>
                  i.request.project === p.id ||
                  canvas.groups[i.id]?.includes(p.canvas),
              )
              .map((i) => ({
                id: "image:" + i.id,
                kind: "Canvas",
                title: i.request.description,
                body: (
                  <img
                    className="w-full"
                    src={"data:image/png;base64," + i.thumbnail}
                    alt="Board image"
                  />
                ),
              })),
            ...(audio.data ?? [])
              .filter(
                (t) =>
                  t.project === p.id || studio.groups[t.id]?.includes(p.studio),
              )
              .map((t) => ({
                id: "audio:" + t.id,
                kind: "Studio",
                title: t.prompt,
                body: <Recording take={t} />,
              })),
          ]}
        />
      </fieldset>
      {error && <p role="alert">{String(error)}</p>}
      <div className="mt-4 grid gap-5 text-sm wrap-anywhere sm:grid-cols-2 [&_h3]:mb-2 [&_h3]:font-semibold [&_section]:min-w-0 [&_section]:border-t [&_section]:border-line [&_section]:pt-3">
        <section>
          <h3>Notes & prompts</h3>
          {p.notes ? (
            <>
              <p className="max-h-44 overflow-auto whitespace-pre-wrap">
                {p.notes}
              </p>
              <button
                className={BUTTON + " text-ember"}
                {...boardDrag(p.id, "notes", p.notes)}
                onClick={() => insert(p.notes!)}
              >
                Insert notes
              </button>
            </>
          ) : (
            <p className="text-muted">Add notes in Edit workspace.</p>
          )}
          {p.prompts?.split("\n").map(
            (s, i) =>
              s.trim() && (
                <button
                  key={i}
                  className={ROW + " w-full text-left"}
                  {...boardDrag(p.id, "prompt:" + s, s)}
                  onClick={() => insert(s)}
                >
                  {s}
                </button>
              ),
          )}
        </section>
        <section>
          <h3>Conversations · {chats.length}</h3>
          {chats
            .filter((c) => match(c.title))
            .map((c) => (
              <button
                key={c.id}
                className={ROW + " w-full text-left"}
                {...boardDrag(p.id, "chat:" + c.id)}
                onClick={() => load(c)}
              >
                {c.title}
              </button>
            ))}
        </section>
        <section>
          <h3>Documents · {docs.length}</h3>
          {docs
            .filter((d) => match(d.name))
            .map((d) => (
              <button
                key={d.id}
                className={ROW + " w-full text-left"}
                {...boardDrag(p.id, "doc:" + d.id)}
                onClick={() => read(d.id)}
              >
                {d.name}
              </button>
            ))}
          <button
            className={BUTTON + " text-ember"}
            onClick={() => open("library")}
          >
            Open Library
          </button>
        </section>
        <section>
          <h3>Project memory</h3>
          {memory.data
            ?.filter((m) => m.project === p.id)
            .map((m) => (
              <p key={m.id}>{m.text}</p>
            ))}
        </section>
        <section>
          <h3>Canvas · {p.canvas || "Project creations"}</h3>
          {images.data
            ?.filter(
              (i) =>
                match(i.request.description) &&
                (i.request.project === p.id ||
                  canvas.groups[i.id]?.includes(p.canvas)),
            )
            .map((i) => (
              <details key={i.id} {...mediaDrag(i)}>
                <summary className="cursor-pointer">
                  {i.request.description}
                </summary>
                <img
                  src={"data:image/png;base64," + i.thumbnail}
                  alt={i.request.description}
                  draggable={false}
                />
                {tools && (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => tools.image(i)}
                  >
                    Edit in Canvas
                  </button>
                )}
              </details>
            ))}
          <button
            className={BUTTON + " text-ember"}
            onClick={() => open("canvas")}
          >
            Open Canvas
          </button>
        </section>
        <section>
          <h3>Studio · {p.studio || "Project creations"}</h3>
          {audio.data
            ?.filter(
              (i) =>
                match(i.prompt) &&
                (i.project === p.id || studio.groups[i.id]?.includes(p.studio)),
            )
            .map((t) => (
              <div key={t.id} {...mediaDrag(t)}>
                <Recording take={t} />
                {tools && (
                  <button
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => tools.sound(t)}
                  >
                    Edit in Studio
                  </button>
                )}
              </div>
            ))}
          <button
            className={BUTTON + " text-ember"}
            onClick={() => open("studio")}
          >
            Open Studio
          </button>
        </section>
      </div>
    </Sheet>
  );
}
