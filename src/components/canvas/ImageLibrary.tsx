import { referenceTime } from "../../lib/constants/imageBenchmarks";
import Sheet from "../shared/Sheet";
import Catalog from "../models/Catalog";
import Remove from "../models/Remove";
import { imageModels } from "../../lib/constants/canvas";
import { ROW } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { size } from "../../lib/utils/models";

function timing(id: string) {
  try {
    const value = JSON.parse(
      localStorage.getItem("canvas.time." + id) ?? "null",
    );
    if (Number.isFinite(value?.seconds))
      return (
        "Last render on this device · " +
        value.seconds.toFixed(1) +
        " s at " +
        value.steps +
        " steps"
      );
  } catch {
    /* Fall back to the reference measurements. */
  }
  return referenceTime(id);
}

export default function ImageLibrary({
  canvas,
  close,
}: {
  canvas: CanvasState;
  close: () => void;
}) {
  const entries = [
    ...imageModels,
    ...canvas.checkpoints.map((m) => ({ ...m, name: m.title })),
  ];
  return (
    <Sheet
      title="Image models"
      description="For quick results, try DreamShaper or SD-Turbo. Both ran on our test laptop with 8 GB of RAM."
      close={close}
    >
      {entries.map((m) => {
        const local =
          canvas.status.data?.installed.some((id) => id === m.id) ||
          "title" in m;
        const active = (canvas.checkpoint?.id ?? canvas.model.id) === m.id;
        return (
          <div
            key={m.id}
            className="flex items-center border-b border-line py-2"
          >
            <button
              className={ROW + " min-w-0 py-2 text-left"}
              onClick={() => {
                canvas.chooseImage(m.id);
                close();
              }}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                {m.name}
                <span className="block text-caption text-muted">
                  {timing(m.id) ?? size(m.bytes)}
                </span>
                <span className="block text-caption text-muted">
                  {m.id === "turbo"
                    ? "No supported LoRAs"
                    : m.id.startsWith("sdxl-")
                      ? "Supports SDXL LoRAs"
                      : "Supports SD 1.5 LoRAs"}
                </span>
              </span>
              <span className="text-ember">
                {!local ? size(m.bytes) : active ? "Selected" : "Use"}
              </span>
            </button>
            {local && (
              <Remove
                id={m.id}
                name={m.name}
                disabled={canvas.download.isPending}
              />
            )}
          </div>
        );
      })}
      <h3 className="mt-5 text-sm font-medium">Find more on Civitai</h3>
      <Catalog image installed={canvas.checkpoints.map((m) => m.id)} />
    </Sheet>
  );
}
