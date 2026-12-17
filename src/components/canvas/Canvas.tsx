import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Download,
  Paintbrush,
  RotateCcw,
  Square,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  example,
  imageModels,
  styles,
  type ImageModel,
} from "../../lib/constants/canvas";
import {
  ACTION,
  CHECKBOX,
  BUTTON,
  LABELED_FIELD,
  ROW,
} from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import ImageDownloads, {
  DownloadSelected,
  ImageProgress,
} from "./ImageDownloads";

function Timer() {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(
      () => setElapsed(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => clearInterval(id);
  }, []);
  return <span className="tabular-nums">Generating… {elapsed}s</span>;
}

export default function Canvas({
  canvas,
  close,
  busy,
}: {
  canvas: CanvasState;
  close: () => void;
  busy: boolean;
}) {
  const { model, status, result, save, generate } = canvas;
  const generating = generate.isPending;
  const ready = status.data?.ready && status.data.installed.length > 0;
  function back() {
    if (generating) void canvas.cancel();
    close();
  }
  function tryExample() {
    canvas.setQuick(false);
    canvas.setStyle("Illustration");
    canvas.setDescription(example.prompt);
    canvas.setSeed(String(example.seed));
    if (status.data?.installed.includes("dreamshaper"))
      canvas.setSelected("dreamshaper");
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) back();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-canvas" />
        <Dialog.Content className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-canvas text-ink outline-none">
          <header className="flex shrink-0 items-center gap-4 border-b border-line px-5 py-2 md:px-8 md:py-3">
            <button
              className={BUTTON + " min-h-control text-muted hover:text-ink"}
              onClick={back}
            >
              <ArrowLeft size={17} />
              {generating ? "Stop and return" : "Back to chat"}
            </button>
            <Dialog.Title className="ml-auto font-display text-2xl font-semibold">
              Canvas
            </Dialog.Title>
          </header>
          <Dialog.Description className="sr-only">
            Generate a 512 by 512 image on this device and save it as a PNG.
          </Dialog.Description>
          <div className="mx-auto my-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_minmax(16rem,37%)] items-center gap-5 p-5 md:gap-10 md:p-8 lg:gap-16 lg:p-12">
            <figure className="mx-auto w-full max-w-[min(32rem,calc(100dvh-12rem))]">
              <div className="relative aspect-square">
                <img
                  src={
                    result
                      ? "data:image/png;base64," + result.png
                      : "/lantern.png"
                  }
                  alt={
                    result?.prompt ??
                    "Example from DreamShaper. " + example.prompt
                  }
                  className="size-full rounded-xl object-contain"
                />
                {generating && (
                  <div
                    role="status"
                    className="absolute inset-0 grid place-items-center rounded-xl bg-black/65 text-sm font-medium"
                  >
                    <Timer />
                  </div>
                )}
              </div>
              <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-caption text-muted">
                {result ? (
                  <>
                    <span>
                      {imageModels.find((m) => m.id === result.variant)?.name} ·{" "}
                      {result.quick ? "Draft · " : ""}
                      {result.seconds.toFixed(1)}s
                    </span>
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      disabled={generating}
                      title="Reuse this seed"
                      onClick={() => canvas.setSeed(String(result.seed))}
                    >
                      Seed {result.seed}
                    </button>
                    <button
                      className={ROW + " mt-1 justify-center! bg-raised"}
                      disabled={generating || save.isPending}
                      onClick={() => save.mutate()}
                    >
                      <Download size={16} />
                      {save.data ? "Saved · Save again" : "Save PNG"}
                    </button>
                    {save.error && (
                      <p role="alert" className="text-danger">
                        {String(save.error)}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <span>DreamShaper 8 LCM · Example</span>
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      onClick={tryExample}
                      disabled={generating}
                    >
                      Use this prompt
                    </button>
                  </>
                )}
              </figcaption>
            </figure>
            <section className="min-w-0">
              {!ready && (
                <div className="mb-5">
                  <h2 className="mb-2 font-display text-2xl font-semibold">
                    Choose an image model
                  </h2>
                  <p className="mb-5 text-sm text-muted">
                    Download once from Hugging Face. Your images and prompts
                    stay on this device.
                  </p>
                  <ImageDownloads canvas={canvas} busy={busy} />
                </div>
              )}
              <form
                className="text-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  canvas.render();
                }}
              >
                <fieldset
                  disabled={generating}
                  className="min-w-0 space-y-4 md:space-y-5"
                >
                  {ready && (
                    <label className="block">
                      Image model
                      <select
                        className={LABELED_FIELD}
                        value={model.id}
                        onChange={(e) =>
                          canvas.setSelected(e.target.value as ImageModel)
                        }
                      >
                        {imageModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                            {status.data?.installed.includes(m.id)
                              ? ""
                              : " · Download"}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block">
                    Prompt
                    <textarea
                      className={LABELED_FIELD}
                      maxLength={900}
                      placeholder="A lantern in the pines at dusk…"
                      value={canvas.description}
                      onChange={(e) => canvas.setDescription(e.target.value)}
                    />
                  </label>
                  <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
                    <label>
                      Style
                      <select
                        className={LABELED_FIELD}
                        value={canvas.style}
                        onChange={(e) =>
                          canvas.setStyle(e.target.value as keyof typeof styles)
                        }
                      >
                        {Object.keys(styles).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Seed
                      <input
                        className={LABELED_FIELD}
                        inputMode="numeric"
                        placeholder="Random"
                        value={canvas.seed}
                        aria-invalid={!canvas.validSeed}
                        onChange={(e) => canvas.setSeed(e.target.value.trim())}
                      />
                    </label>
                  </div>
                  {canvas.installed && model.id === "dreamshaper" && (
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        className={CHECKBOX}
                        checked={canvas.quick}
                        onChange={(e) => canvas.setQuick(e.target.checked)}
                      />
                      Quick draft
                      <span className="text-caption text-muted">4 steps</span>
                    </label>
                  )}
                </fieldset>
                {!canvas.validSeed && (
                  <p role="alert" className="mt-2 text-danger">
                    Use a whole number from 0 to 4294967295 or leave it blank.
                  </p>
                )}
                {ready && (
                  <div className="mt-5">
                    {generating ? (
                      <button
                        type="button"
                        className={ACTION + " w-full"}
                        disabled={canvas.stopping}
                        onClick={() => void canvas.cancel()}
                      >
                        <Square size={15} />
                        Stop generating
                      </button>
                    ) : canvas.installed ? (
                      <button
                        type="submit"
                        className={ACTION + " w-full"}
                        disabled={!canvas.canRender}
                      >
                        {result ? (
                          <RotateCcw size={16} />
                        ) : (
                          <Paintbrush size={16} />
                        )}
                        {result ? "Generate again" : "Generate image"}
                      </button>
                    ) : (
                      <DownloadSelected canvas={canvas} busy={busy} />
                    )}
                    <ImageProgress canvas={canvas} />
                    {generate.error && (
                      <p role="alert" className="mt-2 text-danger">
                        {String(generate.error)}
                      </p>
                    )}
                    {generate.data === false && (
                      <p role="status" className="mt-2 text-muted">
                        Generation stopped.
                      </p>
                    )}
                    <p className="mt-3 text-caption text-muted">
                      {result
                        ? "Save the PNG before replacing it or quitting."
                        : "512 × 512 PNG · Runs on this device"}
                    </p>
                  </div>
                )}
              </form>
            </section>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
