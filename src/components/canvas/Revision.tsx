import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { Paintbrush, Download, Square } from "lucide-react";
import Sheet from "../shared/Sheet";
import { Favourite } from "../shared/HistoryControls";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import {
  renderImage,
  type Artwork,
  type CanvasState,
  type Preview,
} from "../../lib/queries/useCanvas";
import { pixels } from "../../lib/utils/files";
import {
  revisedScene,
  sceneLabel,
  suggestions,
} from "../../lib/utils/revisions";
import type { Picture } from "../../lib/types/chat";

export type RevisionInput = { images: Picture[]; reply: string; chat: string };
type Props = { canvas: CanvasState; input: RevisionInput; close: () => void };

async function original(photo: Picture, chat: string) {
  const png = await pixels(photo, chat);
  const source = photo.canvas!;
  if (source.scene) return { png, scene: source.scene };
  // Older chats saved human-readable settings only. Verify the actual pixels too.
  const rows = await invoke<Artwork[]>("canvas_history");
  for (const entry of rows) {
    if (
      entry.request.prompt !== source.prompt ||
      sceneLabel(entry.request) !== source.settings
    )
      continue;
    if ((await invoke<string>("canvas_image", { id: entry.id })) === png)
      return { png, scene: entry.request };
  }
  throw Error(
    "This older chat needs the original Canvas history entry to recover its settings.",
  );
}

export default function Revision({ canvas, input, close }: Props) {
  const { images, reply, chat } = input;
  const [options] = useState(() => suggestions(reply));
  const [source, setSource] = useState(() => images.findIndex((p) => p.canvas));
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState(false);
  const [results, setResults] = useState<
    Record<number, Preview & { prompt: string }>
  >({});
  const photo = images[source];
  const reference = useQuery({
    queryKey: ["revision", chat, photo.id],
    queryFn: () => original(photo, chat),
    gcTime: 0,
    retry: false,
  });
  const suggestion = options.find((o) => o.image === source + 1) ??
    options.filter((o) => !o.image)[source] ??
    options.find((o) => !o.image) ?? { text: "" };
  const text = drafts[source] ?? suggestion.text;
  function edit(value: string) {
    setDrafts({ ...drafts, [source]: value });
  }
  const result = results[source];
  const previewOnly = !!result && !editing;
  const size = previewOnly ? "max-h-[48dvh]" : "max-h-[28dvh]";
  const scene = reference.data?.scene;
  // Subscribe before the image resolves. On reopen the status can refresh
  // with identical data, so only the fetching flag changes.
  const { data: status, isFetching: checkingModel } = canvas.status;
  const missing =
    scene &&
    status &&
    [
      !(scene.checkpoint
        ? status.checkpoints?.some((c) => c.id === scene.checkpoint)
        : status.installed.includes(scene.variant)) &&
        (scene.model_name || scene.variant),
      scene.community &&
        !status.community?.some((c) => c.id === scene.community) &&
        (scene.lora_name || scene.community),
      scene.lora_name && !scene.community && !scene.lora && scene.lora_name,
    ]
      .filter(Boolean)
      .join(" and ");
  const generate = useMutation({
    mutationFn: async () => {
      if (!scene || !status?.ready || missing)
        throw Error("Check the original model and LoRA.");
      const request = revisedScene(scene, text);
      const preview = await renderImage(request);
      return preview && { ...preview, prompt: request.prompt };
    },
    onSuccess: (preview) => {
      if (preview) {
        setResults((old) => ({ ...old, [source]: preview }));
        setEditing(false);
      }
    },
  });
  const save = useMutation({
    mutationFn: () => invoke<boolean>("export_png", { id: result.id }),
  });
  const stop = useMutation({ mutationFn: canvas.cancel });
  const working = generate.isPending;
  const busy = working || save.isPending;
  const error =
    reference.error ||
    canvas.status.error ||
    generate.error ||
    save.error ||
    stop.error;
  const canRender =
    !!scene &&
    status?.ready &&
    !missing &&
    !busy &&
    !checkingModel &&
    !!text.trim();
  const uri = (png: string) => "data:image/png;base64," + png;
  return (
    <Sheet
      wide
      title="Canvas comparison"
      description="Edit the prompt and render with the original model, seed and LoRA."
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="flex flex-wrap gap-2 mb-3">
        {images.map(
          (p, i) =>
            p.canvas && (
              <button
                key={p.id}
                disabled={busy}
                className={
                  BUTTON +
                  " px-2 min-h-control border " +
                  (source === i
                    ? "border-ember text-ember"
                    : "border-edge text-muted")
                }
                aria-pressed={source === i}
                onClick={() => {
                  setSource(i);
                  setEditing(false);
                  generate.reset();
                  save.reset();
                  stop.reset();
                }}
              >
                <img className="size-7 rounded" src={p.thumb} alt="" />
                Image {i + 1}
              </button>
            ),
        )}
        <span className="self-center text-sm text-muted wrap-anywhere">
          {photo.canvas!.settings}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <figure className="min-w-0">
          <img
            className={
              "mx-auto aspect-square w-full rounded-lg object-contain bg-canvas " +
              size
            }
            alt="Original image"
            src={reference.data ? uri(reference.data.png) : photo.thumb}
          />
          <figcaption className="mt-2 text-sm">
            <details>
              <summary className="cursor-pointer">Original prompt</summary>
              <p className="mt-1 wrap-anywhere text-muted">
                {photo.canvas!.prompt}
              </p>
            </details>
          </figcaption>
        </figure>
        <figure className="min-w-0">
          <div
            className={
              "relative mx-auto aspect-square w-full rounded-lg bg-canvas overflow-hidden " +
              size
            }
          >
            {result && (
              <img
                className="size-full object-contain"
                src={uri(result.png)}
                alt="Revised image"
              />
            )}
            {(working || !result) && (
              <p
                role="status"
                className="absolute inset-0 grid place-items-center text-center text-sm text-muted bg-canvas/80 p-2"
              >
                {working ? "Generating…" : "New image"}
              </p>
            )}
          </div>
          {result && (
            <figcaption className="mt-2 text-sm">
              <details>
                <summary className="cursor-pointer">Rendered prompt</summary>
                <p className="mt-1 wrap-anywhere text-muted">{result.prompt}</p>
              </details>
            </figcaption>
          )}
        </figure>
      </div>
      <div className="mt-3 space-y-3 text-sm">
        {!previewOnly && (
          <>
            {" "}
            {(options.length > 1 || !suggestion.text) && (
              <label className="block">
                Suggestion
                <select
                  className={LABELED_FIELD}
                  disabled={busy}
                  value={options.findIndex((o) => o.text === text)}
                  onChange={(e) => edit(options[Number(e.target.value)].text)}
                >
                  <option disabled value={-1}>
                    Edited prompt
                  </option>
                  {options.map((o, i) => (
                    <option value={i} key={i}>
                      {o.image ? "Image " + o.image : "Suggestion " + (i + 1)} ·{" "}
                      {o.text.slice(0, 65)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="block">
              Revised prompt
              <textarea
                className={LABELED_FIELD}
                disabled={busy}
                value={text}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
          </>
        )}
        {missing && (
          <p role="alert" className="text-danger">
            Reinstall {missing} in Canvas to use the original settings.
          </p>
        )}
        {status && !status.ready && (
          <p role="alert">Canvas needs its image engine to render.</p>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {String(error)}
          </p>
        )}
        {generate.data === null && <p role="status">Generation stopped.</p>}
        <div className="flex flex-wrap items-center justify-end gap-3">
          {result && (
            <>
              <span className="mr-auto text-muted">
                Saved in Canvas history
              </span>
              <Favourite
                id={result.id}
                settings={canvas.settings}
                disabled={busy}
              />
              <button
                className={BUTTON + " min-h-control text-ember"}
                disabled={busy}
                onClick={() => save.mutate()}
              >
                <Download size={16} />
                {save.data ? "Saved · Save again" : "Save PNG"}
              </button>
            </>
          )}
          {previewOnly ? (
            <button
              className={ACTION}
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Edit prompt
            </button>
          ) : working ? (
            <button
              className={ACTION}
              disabled={stop.isPending}
              onClick={() => stop.mutate()}
            >
              <Square size={15} />
              Stop generating
            </button>
          ) : (
            <button
              className={ACTION}
              disabled={!canRender}
              onClick={() => {
                save.reset();
                stop.reset();
                generate.mutate();
              }}
            >
              <Paintbrush size={16} />
              {result ? "Generate again" : "Generate comparison"}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
