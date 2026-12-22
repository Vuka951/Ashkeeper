import { useSyncExternalStore, type DragEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  beginDrag,
  clearDrag,
  dragAsset,
  observeDrag,
  takeDrag,
  shelfType,
} from "./shelfDrag";
import { toPicture } from "../canvas/Gallery";
import type { Navigation } from "../shared/Home";
import type { RecordTake } from "../../lib/queries/useStudio";
import type { Artwork } from "../../lib/queries/useCanvas";

export type MediaTools = Pick<Navigation, "sound" | "image">;
export function mediaDrag(asset: Artwork | RecordTake) {
  return {
    draggable: true,
    title: "Drag to chat or " + ("request" in asset ? "Canvas" : "Studio"),
    onDragEnd: clearDrag,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(
        "text/plain",
        "request" in asset ? asset.request.prompt : asset.prompt,
      );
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
export function ToolDrop({ tools }: { tools?: MediaTools }) {
  const asset = useSyncExternalStore(observeDrag, dragAsset);
  if (!asset || !tools) return null;
  const name = "request" in asset ? "Canvas" : "Studio";
  return (
    <div className="sticky top-0 h-0 z-20">
      <div
        role="status"
        className="rounded-lg border border-dashed border-ember bg-raised p-3 text-center text-sm text-ember"
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(shelfType)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
        }}
        onDrop={(e) => {
          if (!takeDrag(e.dataTransfer) || dragAsset() !== asset) return;
          e.preventDefault();
          clearDrag();
          if ("request" in asset) tools.image(asset);
          else tools.sound(asset);
        }}
      >
        Drop here to open in {name}
      </div>
    </div>
  );
}
