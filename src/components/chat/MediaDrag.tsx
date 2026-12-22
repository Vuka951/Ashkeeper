import { useSyncExternalStore, type DragEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  beginDrag,
  clearDrag,
  dragAsset,
  observeDrag,
  takeDrag,
  shelfType,
  type Asset,
} from "./shelfDrag";
import { sceneLabel } from "../../lib/utils/revisions";
import type { Picture } from "../../lib/types/chat";
import type { Navigation } from "../shared/Home";
import type { Artwork } from "../../lib/queries/useCanvas";

export type MediaTools = Pick<Navigation, "sound" | "image">;
export async function toPicture(entry: Artwork): Promise<Picture> {
  const r = entry.request;
  const png = await invoke<string>("canvas_image", { id: entry.id });
  if (!png) throw Error("This image is no longer available.");
  return {
    id: crypto.randomUUID(),
    name: "Canvas " + r.seed + ".png",
    thumb: "data:image/png;base64," + entry.thumbnail,
    png,
    canvas: {
      description: r.description,
      prompt: r.prompt,
      settings: sceneLabel(r),
      scene: r,
    },
  };
}
export function mediaDrag(asset: Asset, title?: string) {
  return {
    draggable: true,
    title:
      title ?? "Drag to chat or " + ("request" in asset ? "Canvas" : "Studio"),
    onDragEnd: clearDrag,
    onDragStart: (e: DragEvent) => {
      // Remove any browser-provided image URL before adding the opaque handle.
      e.dataTransfer.clearData();
      e.dataTransfer.effectAllowed = "copy";
      beginDrag(
        e.dataTransfer,
        async () => {
          if ("request" in asset)
            return {
              name: "Canvas",
              text: "",
              images: [await toPicture(asset)],
            };
          const { id, kind, seed, prompt, seconds } = asset;
          const analysis = await invoke<string>("listen", { id });
          return {
            name: "Studio",
            text: "",
            audio: [{ id, kind, seed, prompt, seconds, analysis }],
          };
        },
        asset,
      );
    },
  };
}

type Target = { label: string; apply: () => void };
export function MediaTargets({
  choices,
  position = "top-0",
  heading,
}: {
  heading?: string;
  choices: (asset: Asset) => Target[];
  position?: string;
}) {
  const asset = useSyncExternalStore(observeDrag, dragAsset);
  if (!asset) return null;
  const options = choices(asset);
  if (!options.length) return null;
  return (
    <div className={"sticky h-0 z-20 " + position}>
      <div className="flex items-center gap-2" role="status">
        {heading && (
          <span
            className="max-w-[25%] truncate rounded-lg bg-raised px-2 py-2 text-sm"
            title={heading}
          >
            {heading}
          </span>
        )}
        {options.map(({ label, apply }) => (
          <div
            key={label}
            title={label}
            className="flex-1 min-w-0 wrap-anywhere rounded-lg border border-dashed border-ember bg-raised p-3 text-center text-sm text-ember data-[over]:bg-ember data-[over]:text-coal"
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(shelfType)) return;
              e.preventDefault();
              e.stopPropagation();
              e.dataTransfer.dropEffect = "copy";
              e.currentTarget.dataset.over = "yes";
            }}
            onDragLeave={(e) => {
              delete e.currentTarget.dataset.over;
            }}
            onDrop={(e) => {
              if (dragAsset() !== asset || !takeDrag(e.dataTransfer)) return;
              e.preventDefault();
              e.stopPropagation();
              if (e.currentTarget.closest("fieldset:disabled")) {
                clearDrag();
                return;
              }
              clearDrag();
              apply();
            }}
          >
            {label}
          </div>
        ))}
      </div>
    </div>
  );
}
export function ToolDrop({ tools }: { tools?: MediaTools }) {
  if (!tools) return null;
  return (
    <MediaTargets
      position="top-16"
      choices={(asset) => [
        {
          label:
            "Drop here to open in " +
            ("request" in asset ? "Canvas" : "Studio"),
          apply: () => {
            if ("request" in asset) tools.image(asset);
            else tools.sound(asset);
          },
        },
      ]}
    />
  );
}
