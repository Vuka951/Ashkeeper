import Catalog from "../models/Catalog";
import QuickDownload from "../models/QuickDownload";
import Remove from "../models/Remove";
import Sheet from "../shared/Sheet";
import { mapLoras } from "../../lib/constants/canvas";
import { ROW } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
export default function Loras({
  canvas,
  close,
}: {
  canvas: CanvasState;
  close: () => void;
}) {
  const addons = canvas.status.data?.community ?? [];
  return (
    <Sheet
      title="Canvas LoRAs"
      description={
        canvas.model.id === "turbo"
          ? "SD-Turbo cannot use these SD 1.5 LoRAs. Choosing one switches to DreamShaper."
          : "These SD 1.5 LoRAs match " +
            (canvas.checkpoint?.title ?? canvas.model.name) +
            ". Results vary by model."
      }
      close={close}
    >
      {canvas.status.data?.ready && (
        <section className="mt-5">
          <h3 className="text-sm font-medium">Map LoRAs</h3>

          <div role="list" aria-label="Map LoRAs">
            {mapLoras.map(({ id, name, bytes, preset }) => (
              <QuickDownload
                key={id}
                kind="LoRA"
                removeId={id}
                name={name}
                bytes={bytes}
                description={preset}
                installed={!!canvas.status.data?.loras.includes(id)}
                disabled={canvas.download.isPending}
                progress={
                  canvas.download.isPending && canvas.download.variables === id
                    ? canvas.progress
                    : undefined
                }
                onSelect={() => {
                  canvas.selectAsset(id);
                  close();
                }}
                onDownload={() => canvas.download.mutate(id)}
              />
            ))}
          </div>
          {canvas.download.error &&
            mapLoras.some((a) => a.id === canvas.download.variables) && (
              <p role="alert" className="mt-2 text-sm text-danger">
                {String(canvas.download.error)}
              </p>
            )}
        </section>
      )}

      {addons.map((a) => (
        <div key={a.id} className="flex items-center">
          <button
            className={ROW + " min-w-0 text-left"}
            onClick={() => {
              canvas.chooseCommunity(a.id);
              close();
            }}
          >
            <span className="flex-1 wrap-anywhere">{a.title}</span>
            <span className="text-ember">Use</span>
          </button>
          <Remove id={a.id} name={a.title} />
        </div>
      ))}
      <Catalog lora installed={addons.map((a) => a.id)} />
    </Sheet>
  );
}
