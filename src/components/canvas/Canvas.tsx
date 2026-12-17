import ImageLibrary from "./ImageLibrary";
import Loras from "./Loras";
import PromptEditor from "./PromptEditor";
import type { Model } from "../../lib/types/chat";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Download,
  Layers,
  Paintbrush,
  RotateCcw,
  Square,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  example,
  imageModels,
  presets,
  mapLoras,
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
  writer,
  openLibrary,
  canvas,
  close,
  busy,
}: {
  writer?: Model;
  openLibrary: () => void;
  canvas: CanvasState;
  close: () => void;
  busy: boolean;
}) {
  const { model, status, result, save, generate } = canvas;
  const [library, setLibrary] = useState(false);
  const [loras, setLoras] = useState(false);
  const generating = generate.isPending;
  const working = generating || canvas.improve.isPending;
  const ready =
    status.data?.ready &&
    (canvas.checkpoints.length > 0 ||
      status.data.installed.length > 0 ||
      !!canvas.preset.model);
  const used = mapLoras.find((a) => a.id === result?.lora);
  const sample = canvas.adapter;
  function back() {
    if (working) void canvas.cancel();
    close();
  }
  function tryExample() {
    canvas.selectPreset(sample?.preset ?? "Fantasy illustration");
    canvas.setDescription(sample?.example ?? example.prompt);
    canvas.setSeed(String(sample?.seed ?? example.seed));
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
              {working ? "Stop and return" : "Back to chat"}
            </button>
            {status.data?.ready && (
              <button
                className={ROW + " w-auto! text-ember!"}
                disabled={working || busy}
                onClick={() => setLibrary(true)}
              >
                <Paintbrush size={16} />
                Models
              </button>
            )}
            {library && (
              <ImageLibrary canvas={canvas} close={() => setLibrary(false)} />
            )}
            {status.data?.ready && (
              <button
                className={ROW + " w-auto! text-lilac!"}
                disabled={working || busy}
                onClick={() => setLoras(true)}
              >
                <Layers size={16} />
                LoRAs
              </button>
            )}
            {loras && <Loras canvas={canvas} close={() => setLoras(false)} />}
            <Dialog.Title className="ml-auto font-display text-2xl font-semibold">
              Canvas
            </Dialog.Title>
          </header>
          <Dialog.Description className="sr-only">
            Generate a 512 by 512 image on this device and save it as a PNG.
          </Dialog.Description>
          <div className="mx-auto my-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_minmax(18rem,37%)] items-center gap-5 p-5 md:gap-10 md:p-8 lg:gap-16 lg:p-12">
            <figure className="mx-auto w-full max-w-[min(32rem,calc(100dvh-12rem))]">
              <div className="relative aspect-square">
                <img
                  src={
                    result
                      ? "data:image/png;base64," + result.png
                      : sample
                        ? "/" + sample.id + ".png"
                        : "/lantern.png"
                  }
                  alt={
                    result?.prompt ??
                    "Example from DreamShaper. " +
                      (sample?.example ?? example.prompt)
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
                      {result.checkpoint
                        ? (canvas.checkpoints.find(
                            (m) => m.id === result.checkpoint,
                          )?.title ?? "SD 1.5")
                        : imageModels.find((m) => m.id === result.variant)
                            ?.name}{" "}
                      · {used && used.preset + " · "}
                      {result.quick ? "Draft · " : ""}
                      {result.seconds.toFixed(1)}s
                    </span>
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      disabled={working}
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
                    <span>
                      {sample?.preset ?? "DreamShaper 8 LCM"} · Example
                    </span>
                    <button
                      className={BUTTON + " min-h-control text-ember"}
                      onClick={tryExample}
                      disabled={working}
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
                    Download a model here or browse Models above. Your images
                    and prompts stay on this device.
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
                  className="min-w-0 space-y-3 md:space-y-4"
                >
                  <div>
                    <label className="block">
                      Preset
                      <select
                        className={LABELED_FIELD}
                        disabled={canvas.improve.isPending}
                        value={canvas.preset.name}
                        onChange={(e) => canvas.selectPreset(e.target.value)}
                      >
                        {presets.map((p) => (
                          <option key={p.name}>{p.name}</option>
                        ))}
                      </select>
                    </label>
                    {canvas.community && (
                      <button
                        className={ROW + " mt-1 text-lilac!"}
                        disabled={working}
                        onClick={() => canvas.selectPreset(canvas.preset.name)}
                      >
                        <span className="truncate">
                          {canvas.community.title}
                        </span>{" "}
                        ×
                      </button>
                    )}
                    {canvas.adapter && (
                      <p
                        role="status"
                        className="mt-2 flex items-center gap-2 text-caption text-muted"
                      >
                        <Layers
                          aria-hidden="true"
                          size={16}
                          className="shrink-0 text-lilac"
                        />
                        {canvas.adapter.name} LoRA
                      </p>
                    )}
                  </div>
                  <PromptEditor
                    canvas={canvas}
                    writer={writer}
                    openLibrary={openLibrary}
                  />
                  <div className="grid grid-cols-[minmax(0,1fr)_5.25rem] gap-3 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
                    {ready && (
                      <label className="block">
                        Image model
                        <select
                          className={LABELED_FIELD}
                          disabled={canvas.improve.isPending}
                          value={canvas.checkpoint?.id ?? model.id}
                          title={canvas.checkpoint?.title ?? model.name}
                          onChange={(e) => canvas.chooseImage(e.target.value)}
                        >
                          {canvas.checkpoints.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.title}
                            </option>
                          ))}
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
                  {ready &&
                    !canvas.missing &&
                    !canvas.checkpoint &&
                    !canvas.community &&
                    !canvas.adapter &&
                    model.id === "dreamshaper" && (
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          className={CHECKBOX}
                          checked={canvas.quick}
                          onChange={(e) => canvas.setQuick(e.target.checked)}
                        />
                        <span>
                          Quick draft{" "}
                          <span className="text-caption text-muted">
                            · 4 steps instead of 6
                          </span>
                          <span className="block text-caption text-muted">
                            Faster at the same size. Lower guidance can change
                            details.
                          </span>
                        </span>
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
                    ) : !canvas.missing ? (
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
                    {canvas.adapter && canvas.missing && (
                      <p className="mt-2 text-caption text-muted">
                        {canvas.missing.id === "dreamshaper"
                          ? "This preset needs DreamShaper first."
                          : "This LoRA downloads from Civitai."}
                      </p>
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
