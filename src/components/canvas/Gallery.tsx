import { mediaDrag, MediaTargets, toPicture } from "../chat/MediaDrag";
export { toPicture } from "../chat/MediaDrag";
import {
  HistorySearch,
  Organise,
  useHistorySearch,
} from "../shared/HistorySearch";
import { Favourite, HistoryControls } from "../shared/HistoryControls";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Download,
  Trash2,
  MessageSquarePlus,
  Circle,
} from "lucide-react";
import { useState } from "react";
import Sheet from "../shared/Sheet";
import { ACTION, BUTTON, ICON } from "../../lib/constants/styles";
import type { Artwork, CanvasState } from "../../lib/queries/useCanvas";

import type { Attachment, Picture } from "../../lib/types/chat";
export type ChatTransfer = {
  file: Attachment | null;
  attach: (images: Picture[]) => void;
};

const uri = (png: string) => "data:image/png;base64," + png;

export default function Gallery({
  transfer,
  canvas,
  close,
}: {
  transfer: ChatTransfer;
  canvas: CanvasState;
  close: () => void;
}) {
  const [ids, pick] = useState<number[]>([]);
  const current = transfer.file?.images ?? [];
  const available = 4 - current.length;
  const send = useMutation({
    mutationFn: async (entries: Artwork[]) => {
      if (transfer.file && (!transfer.file.images || transfer.file.asText))
        throw Error("Finish or remove your chat attachment first.");
      if (entries.length > available)
        throw Error("Chat holds four images. Remove one in chat first.");
      return [...current, ...(await Promise.all(entries.map(toPicture)))];
    },
  });
  const add = (entries: Artwork[]) =>
    send.mutate(entries, { onSuccess: transfer.attach });
  const [selected, select] = useState<Artwork>();
  const history = useQuery({
    queryKey: ["canvas-history"],
    queryFn: async () => {
      const entries = await invoke<Artwork[]>("canvas_history");
      return entries.map((entry) => {
        const r = entry.request;
        return {
          ...entry,
          request: {
            ...r,
            description: r.description || r.prompt,
            model_name: r.model_name || r.variant,
            preset: r.preset ?? "",
          },
        };
      });
    },
    gcTime: 0,
  });
  const picks = ids.flatMap(
    (id) => history.data?.find((e) => e.id === id) ?? [],
  );
  const chosen = picks.map((e) => e.id);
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
      pick((list) => list.filter((e) => e !== id));
      select(undefined);
      await history.refetch();
    },
  });
  return (
    <Sheet
      wide
      title="Canvas history"
      description={
        selected
          ? "Send the image and its prompt to chat, reuse its settings or save a PNG."
          : "Drag or select up to four images for chat."
      }
      close={close}
    >
      {!send.isPending && !remove.isPending && (
        <MediaTargets
          choices={(item) => {
            if (!("request" in item)) return [];
            const asset = history.data?.find(
              (t) => t.id === item.id && t.request.seed === item.request.seed,
            );
            if (!asset) return [];
            const batch = chosen.includes(asset.id) ? picks : [asset];
            const actions = [
              {
                label:
                  batch.length > 1
                    ? "Add " + batch.length + " to chat"
                    : "Add to chat",
                apply: () => add(batch),
              },
            ];
            if (!selected)
              actions.push({
                label: "View settings",
                apply: () => select(asset),
              });
            return actions;
          }}
        />
      )}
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
      {!selected && !available && (
        <p className="mb-3 text-sm text-muted">
          Chat already has four images. Remove one there to add another.
        </p>
      )}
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
          send={() => add([selected])}
          sending={send.isPending}
          names={search.collections}
          entry={selected}
          canvas={canvas}
          close={close}
          back={() => {
            send.reset();
            select(undefined);
          }}
          deleting={remove.isPending}
          remove={() => remove.mutate(selected.id)}
        />
      ) : (
        <div className="grid grid-cols-3 gap-3 md:grid-cols-4 md:gap-4">
          {items?.map((entry) => (
            <div className="relative min-w-0" key={entry.id}>
              <button
                {...(!send.isPending &&
                  !remove.isPending &&
                  mediaDrag(entry, "Drag to chat or view settings"))}
                disabled={send.isPending}
                className="group w-full min-w-0 cursor-pointer rounded-lg text-left outline-offset-4 focus-visible:outline-ember"
                onClick={() => {
                  send.reset();
                  remove.reset();
                  select(entry);
                }}
              >
                <img
                  draggable={false}
                  loading="lazy"
                  decoding="async"
                  src={uri(entry.thumbnail)}
                  alt=""
                  className="aspect-square w-full rounded-lg object-contain group-hover:brightness-110"
                />
                <span className="mt-2 block truncate text-sm group-hover:text-ember">
                  {entry.request.description}
                </span>
                <span className="block truncate text-caption text-muted">
                  {entry.request.model_name} · {entry.request.seed}
                </span>
              </button>
              <button
                type="button"
                className={
                  ICON +
                  " absolute left-1 top-1 bg-black/70 text-white hover:bg-black/90!"
                }
                aria-pressed={chosen.includes(entry.id)}
                aria-label={"Select for chat: " + entry.request.description}
                title="Select for chat"
                disabled={
                  send.isPending ||
                  (!chosen.includes(entry.id) && picks.length >= available)
                }
                onClick={() => {
                  send.reset();
                  pick(
                    chosen.includes(entry.id)
                      ? chosen.filter((id) => id !== entry.id)
                      : [...chosen, entry.id],
                  );
                }}
              >
                {chosen.includes(entry.id) ? (
                  <span className="grid size-6 place-items-center rounded-full bg-ember text-coal">
                    {current.length + chosen.indexOf(entry.id) + 1}
                  </span>
                ) : (
                  <Circle size={19} />
                )}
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
      {!selected && picks.length > 0 && (
        <div className="sticky bottom-0 z-10 mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-raised py-2">
          <span className="text-sm text-muted" role="status">
            {picks.length} selected
            {current.length > 0 ? " · " + current.length + " in chat" : ""}
          </span>
          <div className="flex items-center gap-4">
            <button
              className={BUTTON + " min-h-control text-muted"}
              disabled={send.isPending}
              onClick={() => {
                pick([]);
                send.reset();
              }}
            >
              Clear selection
            </button>
            <button
              className={ACTION}
              disabled={send.isPending}
              onClick={() => add(picks)}
            >
              <MessageSquarePlus size={16} />
              {send.isPending ? "Adding…" : "Send to chat"}
            </button>
          </div>
        </div>
      )}
      {send.error && (
        <p
          role="alert"
          className="sticky bottom-0 bg-raised py-2 text-sm text-danger"
        >
          {String(send.error)}
        </p>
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
  send,
  sending,
  names,
  entry,
  canvas,
  close,
  back,
  remove,
  deleting,
}: {
  send: () => void;
  sending: boolean;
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
    r.model_name !== "Map renderer" &&
      !(r.checkpoint
        ? canvas.checkpoints.some((m) => m.id === r.checkpoint)
        : status?.installed.includes(r.variant)) &&
      r.model_name,
    r.community &&
      !status?.community?.some((a) => a.id === r.community) &&
      r.lora_name,
    r.controls?.second &&
      !status?.community?.some((a) => a.id === r.controls?.second) &&
      "Second LoRA",
  ].filter(Boolean);
  const busy = deleting || save.isPending || sending;
  const error = image.error || save.error;
  return (
    <div className="grid gap-5 sm:grid-cols-2 min-[500px]:grid-cols-2">
      <img
        {...(!busy ? mediaDrag(entry, "Drag to chat") : { draggable: false })}
        className="aspect-square w-full object-contain rounded-xl"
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
          Seed {r.seed}
          {r.preset && " · " + r.preset}
          {r.quick && " · Quick draft"}
          {r.controls?.landscape && " · Landscape"}
          {r.controls?.portrait && " · Portrait"}
          {r.controls?.steps && " · " + r.controls.steps + " steps"}
          {r.controls?.guidance && " · CFG " + r.controls.guidance}
          {r.controls?.strength && " · LoRA × " + r.controls.strength}
          {r.controls?.second &&
            " · Second × " + (r.controls.second_strength ?? 1)}
        </p>
        <p className="wrap-anywhere">
          {r.controls?.negative && "Negative prompt · " + r.controls.negative}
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
                canvas.restore(
                  entry,
                  image.data!,
                  r.model_name !== "Map renderer" && !missing.length,
                );
                close();
              }}
            >
              {r.model_name === "Map renderer" || missing.length
                ? "Reuse prompt and seed"
                : "Reuse settings"}
            </button>
            <button
              className={BUTTON + " min-h-control text-ember"}
              disabled={busy}
              onClick={send}
            >
              <MessageSquarePlus size={16} />
              {sending ? "Adding…" : "Send to chat"}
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
