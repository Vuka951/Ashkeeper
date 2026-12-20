import Catalog from "../models/Catalog";
import Remove from "../models/Remove";
import Sheet from "../shared/Sheet";
import { ROW } from "../../lib/constants/styles";
import { size } from "../../lib/utils/models";
import type { CanvasState } from "../../lib/queries/useCanvas";

export default function Loras({
  canvas,
  close,
}: {
  canvas: CanvasState;
  close: () => void;
}) {
  const addons = canvas.compatible;
  return (
    <Sheet
      title="LoRAs"
      description="A LoRA is a small, optional add-on that helps an image model draw a particular style or subject. Try one for watercolor landscapes or top-down maps. You can draw without one."
      close={close}
    >
      <details className="mb-3 text-sm text-muted">
        <summary className="cursor-pointer text-ember">
          How do I use one?
        </summary>
        <p className="mt-2">
          LoRA stands for low-rank adaptation. It adjusts the model while you
          draw. Download one, choose Use, then describe your scene. Some artists
          suggest specific words to include in your prompt.
        </p>
        <p className="mt-2">
          Use Generation settings to adjust strength or add a second compatible
          LoRA. Click × beside the primary LoRA to turn both off. The trash icon
          removes the download.
        </p>
      </details>
      <p className="text-sm text-muted">
        {canvas.model.id === "turbo"
          ? "SD-Turbo cannot use these SD 1.5 LoRAs. Choosing one switches to DreamShaper."
          : "These " +
            (canvas.xl ? "SDXL" : "SD 1.5") +
            " LoRAs match " +
            (canvas.checkpoint?.title ?? canvas.model.name) +
            ". Results vary by model."}
      </p>
      {!!addons.length && (
        <section aria-label="Installed LoRAs">
          <h3 className="mt-4 text-caption text-muted">Installed</h3>
          {addons.map((a) => {
            const active = canvas.community?.id === a.id;
            return (
              <div
                key={a.id}
                className="flex items-center border-b border-line"
              >
                <button
                  className={ROW + " min-w-0 py-2 text-left"}
                  onClick={() => {
                    if (active) canvas.clearCommunity();
                    else canvas.chooseCommunity(a.id);
                    close();
                  }}
                >
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    {a.title}
                    <span className="block text-caption text-muted">
                      {size(a.bytes)}
                    </span>
                  </span>
                  <span className="text-ember">
                    {active ? "Turn off" : "Use"}
                  </span>
                </button>
                <Remove id={a.id} name={a.title} />
              </div>
            );
          })}
        </section>
      )}
      {canvas.status.data?.community
        ?.filter((a) => !addons.includes(a))
        .map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between gap-2 text-caption text-muted mt-2"
          >
            <span className="min-w-0 wrap-anywhere">
              {a.title} · Requires {canvas.xl ? "SD 1.5" : "SDXL"}
            </span>
            <Remove id={a.id} name={a.title} />
          </div>
        ))}
      <Catalog
        key={String(canvas.xl)}
        xl={canvas.xl}
        lora
        installed={addons.map((a) => a.id)}
      />
    </Sheet>
  );
}
