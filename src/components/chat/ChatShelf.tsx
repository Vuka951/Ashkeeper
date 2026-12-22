import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { BUTTON, ROW } from "../../lib/constants/styles";
import type { Project } from "../../lib/queries/projects";
import type { Artwork } from "../../lib/queries/useCanvas";
import type { RecordTake } from "../../lib/queries/useStudio";
import type { Picture } from "../../lib/types/chat";
import { type MediaSearch, matchesMedia } from "../../lib/utils/actions";
import { useHistorySettings } from "../../lib/queries/useHistorySettings";
import { Recording } from "../projects/Workspace";
import { toPicture } from "../canvas/Gallery";
import Sheet from "../shared/Sheet";

export default function ChatShelf({
  search,
  project,
  close,
  insert,
  attach,
  busy,
  workspace,
}: {
  search: MediaSearch;
  project?: Project;
  close: () => void;
  insert: (s: string) => void;
  attach?: (p: Picture) => void;
  busy: boolean;
  workspace: () => void;
}) {
  const [wide, resize] = useState(innerWidth >= 1024);
  useEffect(() => {
    const update = () => resize(innerWidth >= 1024);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const canvas = search.media !== "studio",
    studio = search.media !== "canvas";
  const art = useHistorySettings("canvas", canvas),
    sound = useHistorySettings("studio", studio);
  const images = useQuery({
    queryKey: ["workspace-images"],
    enabled: canvas,
    staleTime: 0,
    queryFn: () => invoke<Artwork[]>("canvas_history"),
  });
  const tracks = useQuery({
    queryKey: ["studio-history"],
    enabled: studio,
    staleTime: 0,
    queryFn: () => invoke<RecordTake[]>("studio_history"),
  });
  const [selected, select] = useState<Artwork>();
  const picture = useQuery({
    queryKey: ["shelf-picture", selected?.id],
    enabled: !!selected,
    gcTime: 0,
    queryFn: () => toPicture(selected!),
  });
  const download = useMutation({
    mutationFn: (id: number) => invoke<boolean>("export_png", { id }),
  });
  const [limit, more] = useState(12);
  const title = search.workspace
    ? project!.name
    : search.favourites
      ? "Favourite results"
      : "Media results";
  const cards = canvas
    ? (images.data?.filter(({ id, request: r }) => {
        const groups = art.groups[id] ?? [];
        return matchesMedia(
          search,
          [r.description, r.prompt, r.preset, r.model_name, ...groups].join(
            " ",
          ),
          art.has(id),
          !!project &&
            (r.project === project.id ||
              (!!project.canvas && groups.includes(project.canvas))),
        );
      }) ?? [])
    : [];
  const takes = studio
    ? (tracks.data?.filter((t) => {
        const groups = sound.groups[t.id] ?? [];
        return matchesMedia(
          search,
          [t.prompt, t.kind, ...groups].join(" "),
          sound.has(t.id),
          !!project &&
            (t.project === project.id ||
              (!!project.studio && groups.includes(project.studio))),
        );
      }) ?? [])
    : [];
  const loading =
    (canvas && (art.busy || images.isPending)) ||
    (studio && (sound.busy || tracks.isPending));
  const error =
    images.error ||
    tracks.error ||
    art.error ||
    sound.error ||
    picture.error ||
    download.error;
  function add(value: string) {
    insert(value);
    if (!wide) close();
  }
  const body = (
    <div className="space-y-3 text-sm wrap-anywhere">
      {search.workspace && project && (
        <>
          <button
            className={BUTTON + " text-ember min-h-control"}
            disabled={busy}
            onClick={workspace}
          >
            Full workspace
          </button>
          <h3 className="text-muted">Insert into your draft</h3>
          {[project.notes, ...(project.prompts ?? "").split("\n")].map(
            (s, i) =>
              s?.trim() ? (
                <button
                  key={i}
                  className={ROW + " text-left"}
                  onClick={() => add(s)}
                >
                  <span className="line-clamp-3">{s}</span>
                </button>
              ) : null,
          )}
          {project.workspace?.pages?.map((p) => (
            <button key={p.id} className={ROW} onClick={() => add(p.text)}>
              {p.title}
            </button>
          ))}
          {!project.notes &&
            !project.prompts &&
            !project.workspace?.pages?.length && (
              <p>No notes yet. Add them in the full workspace.</p>
            )}
        </>
      )}
      <p className="text-muted">
        {search.scope ? "This project" : "All projects"} ·{" "}
        {search.terms.join(" ") || "Media"}
      </p>
      {error && <p role="alert">{String(error)}</p>}
      {loading && !error ? (
        <p role="status">Searching…</p>
      ) : (
        <p>
          {cards.length} {cards.length === 1 ? "image" : "images"} ·{" "}
          {takes.length} {takes.length === 1 ? "recording" : "recordings"}
        </p>
      )}
      {selected && (
        <div className="space-y-2">
          <button
            className={BUTTON + " text-ember"}
            onClick={() => select(undefined)}
          >
            Back to results
          </button>
          {picture.data && (
            <img
              alt={selected.request.description}
              className="w-full rounded-lg"
              src={"data:image/png;base64," + picture.data.png}
            />
          )}
          <p>{selected.request.description || selected.request.prompt}</p>
          <div className="flex flex-wrap gap-3 text-ember">
            <button
              className={BUTTON + " min-h-control"}
              onClick={() => add(selected.request.prompt)}
            >
              Insert prompt
            </button>
            <button
              className={BUTTON + " min-h-control"}
              disabled={busy || !attach || !picture.data}
              onClick={() => {
                if (picture.data && attach) {
                  attach(picture.data);
                  if (!wide) close();
                }
              }}
            >
              Attach to chat
            </button>
            <button
              className={BUTTON + " min-h-control"}
              disabled={download.isPending}
              onClick={() => download.mutate(selected.id)}
            >
              Export PNG
            </button>
          </div>
        </div>
      )}
      {!selected && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {cards.slice(0, limit).map((a) => (
              <button
                key={a.id}
                className="cursor-pointer text-left"
                onClick={() => select(a)}
              >
                <img
                  alt=""
                  className="w-full rounded-lg"
                  src={"data:image/png;base64," + a.thumbnail}
                />
                <span className="line-clamp-2">
                  {art.has(a.id) ? "★ " : ""}
                  {a.request.description || a.request.prompt}
                </span>
              </button>
            ))}
          </div>
          {takes.slice(0, limit).map((t) => (
            <div key={t.id}>
              <Recording take={t} />
              <button
                className={BUTTON + " text-ember min-h-control"}
                onClick={() => add(t.prompt)}
              >
                Insert prompt
              </button>
            </div>
          ))}
          {Math.max(cards.length, takes.length) > limit && (
            <button className={ROW} onClick={() => more(limit + 12)}>
              Show more
            </button>
          )}
        </>
      )}
    </div>
  );
  return wide ? (
    <aside
      aria-label={title}
      className="w-80 shrink-0 border-l border-line bg-raised p-4 overflow-auto"
    >
      <div className="flex items-center justify-between mb-3">
        <h2 className="font-medium truncate">{title}</h2>
        <button
          className={BUTTON + " text-ember min-h-control"}
          onClick={close}
        >
          Close
        </button>
      </div>
      {body}
    </aside>
  ) : (
    <Sheet title={title} description="Use a result in your chat." close={close}>
      {body}
    </Sheet>
  );
}
