import {
  HistorySearch,
  Organise,
  useHistorySearch,
} from "../shared/HistorySearch";
import { Favourite, HistoryControls } from "../shared/HistoryControls";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { useState } from "react";
import Sheet from "../shared/Sheet";
import { ACTION, BUTTON, ICON } from "../../lib/constants/styles";
import type { Artwork, CanvasState } from "../../lib/queries/useCanvas";

const uri = (png: string) => "data:image/png;base64," + png;

export default function Gallery({
  canvas,
  close,
}: {
  canvas: CanvasState;
  close: () => void;
}) {
  const [selected, select] = useState<Artwork>();
  const history = useQuery({
    queryKey: ["canvas-history"],
    queryFn: () => invoke<Artwork[]>("canvas_history"),
    gcTime: 0,
  });
  const [only, setOnly] = useState(false);
  const search = useHistorySearch(
    history.data,
    canvas.settings,
    only,
    ({ request: r }) => ({
      model: r.model_name,
      text: r.description + " " + r.prompt,
      seed: r.seed,
      preset: r.preset,
      lora: r.lora_name || "No LoRA",
    }),
  );
  const { items } = search;
  const remove = useMutation({
    mutationFn: (id: number) => invoke("canvas_delete", { id }),
    onSuccess: async (_, id) => {
      canvas.forget(id);
      select(undefined);
      await history.refetch();
    },
  });
  return (
    <Sheet
      wide
      title="Canvas history"
      description="Choose an image to see its settings or save a PNG."
      close={close}
    >
      {!selected && (
        <HistoryControls
          settings={canvas.settings}
          only={only}
          setOnly={setOnly}
          empty={search.total === 0}
          disabled={remove.isPending}
        />
      )}
      {!selected && <HistorySearch search={search} canvas />}
      {history.error && (
        <p role="alert" className="text-danger">
          {String(history.error)}
        </p>
      )}
      {history.isPending && <p role="status">Loading images…</p>}
      {!only && history.data?.length === 0 && (
        <p className="py-8 text-center text-muted">
          Your next image will appear here.
        </p>
      )}
      {selected ? (
        <Detail
          names={search.collections}
          entry={selected}
          canvas={canvas}
          close={close}
          back={() => select(undefined)}
          deleting={remove.isPending}
          remove={() => remove.mutate(selected.id)}
        />
      ) : (
        <div className="grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-4">
          {items?.map((entry) => (
            <div className="relative min-w-0" key={entry.id}>
              <button
                className="group w-full min-w-0 cursor-pointer rounded-lg text-left outline-offset-4 focus-visible:outline-ember"
                onClick={() => {
                  remove.reset();
                  select(entry);
                }}
              >
                <img
                  loading="lazy"
                  decoding="async"
                  src={uri(entry.thumbnail)}
                  alt=""
                  className="aspect-square w-full rounded-lg object-cover group-hover:brightness-110"
                />
                <span className="mt-2 block truncate text-sm group-hover:text-ember">
                  {entry.request.description}
                </span>
                <span className="block truncate text-caption text-muted">
                  {entry.request.model_name} · {entry.request.seed}
                </span>
              </button>
              <Favourite
                overlay
                settings={canvas.settings}
                id={entry.id}
                disabled={remove.isPending}
              />
            </div>
          ))}
        </div>
      )}
      {remove.error && (
        <p role="alert" className="text-danger">
          {String(remove.error)}
        </p>
      )}
    </Sheet>
  );
}

function Detail({
  names,
  entry,
  canvas,
  close,
  back,
  remove,
  deleting,
}: {
  names: string[];
  entry: Artwork;
  canvas: CanvasState;
  close: () => void;
  back: () => void;
  remove: () => void;
  deleting: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const { id, request: r } = entry;
  const image = useQuery({
    queryKey: ["canvas-image", id],
    queryFn: () => invoke<string>("canvas_image", { id }),
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: () => invoke<boolean>("export_png", { id }),
  });
  const status = canvas.status.data;
  const missing = [
    !(r.checkpoint
      ? canvas.checkpoints.some((m) => m.id === r.checkpoint)
      : status?.installed.includes(r.variant)) && r.model_name,
    r.community &&
      !status?.community?.some((a) => a.id === r.community) &&
      r.lora_name,
  ].filter(Boolean);
  const busy = deleting || save.isPending;
  const error = image.error || save.error;
  return (
    <div className="grid gap-5 sm:grid-cols-2 min-[500px]:grid-cols-2">
      <img
        className="aspect-square w-full rounded-xl"
        src={uri(image.data ?? entry.thumbnail)}
        alt={r.description}
      />
      <div className="min-w-0 text-sm">
        <div className="flex items-center justify-between">
          <button
            className={BUTTON + " text-muted min-h-control"}
            disabled={busy}
            onClick={back}
          >
            <ArrowLeft size={16} />
            All images
          </button>
          <div className="flex">
            <Organise id={id} settings={canvas.settings} names={names} />
            <Favourite settings={canvas.settings} id={id} disabled={busy} />
            <button
              className={ICON}
              aria-label="Delete image"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <p className="mt-2 text-caption text-muted">
          {new Date(entry.created).toLocaleString()}
        </p>
        <p className="my-3 max-h-32 overflow-auto whitespace-pre-wrap wrap-anywhere">
          {r.description}
        </p>
        <p>
          {r.model_name}
          {r.lora_name && " · " + r.lora_name}
        </p>
        <p className="mt-1 text-muted">
          Seed {r.seed} · {r.preset}
          {r.quick && " · Quick draft"}
        </p>
        {r.prompt !== r.description.trim() && (
          <details className="mt-3">
            <summary className="cursor-pointer text-ember">Full prompt</summary>
            <p className="mt-2 wrap-anywhere">{r.prompt}</p>
          </details>
        )}
        {missing.length > 0 && (
          <p className="mt-3 text-muted">
            Missing {missing.join(" and ")}. Reinstall to restore all settings,
            or reuse the prompt and seed with your current model.
          </p>
        )}
        {confirm ? (
          <div className="mt-4">
            <p>Delete this image from History? Exported PNGs stay on disk.</p>
            <div className="flex gap-4">
              <button
                className={BUTTON + " min-h-control text-danger"}
                disabled={busy}
                onClick={remove}
              >
                Delete from history
              </button>
              <button
                className={BUTTON + " min-h-control"}
                disabled={busy}
                onClick={() => setConfirm(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              className={ACTION}
              disabled={!image.data || busy}
              onClick={() => {
                canvas.restore(entry, image.data!, !missing.length);
                close();
              }}
            >
              {missing.length ? "Reuse prompt and seed" : "Reuse settings"}
            </button>
            <button
              className={BUTTON + " min-h-control text-ember"}
              disabled={busy}
              onClick={() => save.mutate()}
            >
              <Download size={16} />
              {save.data ? "Saved · Save again" : "Save PNG"}
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-danger">
            {String(error)}
          </p>
        )}
      </div>
    </div>
  );
}
