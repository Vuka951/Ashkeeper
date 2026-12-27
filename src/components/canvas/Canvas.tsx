import Hearth from "../shared/Hearth";
import Load from "../shared/Load";
import Paint, { uri } from "./Paint";
import Extras from "./Extras";
import Generation, { dimensions } from "./Generation";
import { Favourite } from "../shared/HistoryControls";
import Gallery, { type ChatTransfer } from "./Gallery";
import QuickDraft from "./QuickDraft";
import ImageLibrary from "./ImageLibrary";
import Loras from "./Loras";
import PromptEditor from "./PromptEditor";
import type { Model } from "../../lib/types/chat";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Download,
  Layers,
  History,
  Paintbrush,
  RotateCcw,
  Square,
} from "lucide-react";
import { useEffect, useState } from "react";
import { example, imageModels, presets } from "../../lib/constants/canvas";
import { ACTION, BUTTON, LABELED_FIELD, ROW } from "../../lib/constants/styles";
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
  transfer,
  writer,
  openLibrary,
  canvas,
  close,
  busy,
}: {
  transfer: ChatTransfer;
  writer?: Model;
  openLibrary: () => void;
  canvas: CanvasState;
  close: () => void;
  busy: boolean;
}) {
  const { model, status, result, save, generate } = canvas;
  const [gallery, setGallery] = useState(false);
  const [library, setLibrary] = useState(false);
  const [painting, paint] = useState(false);
  const [loras, setLoras] = useState(false);
  const generating = generate.isPending;
  const working = generating || canvas.improve.isPending;
  const ready =
    status.data?.ready &&
    (canvas.checkpoints.length > 0 ||
      status.data.installed.length > 0 ||
      !!canvas.preset.model);

  function back() {
    if (working) void canvas.cancel();
    close();
  }
  function tryExample() {
    canvas.configure({});
    canvas.setCount(1);
    canvas.selectPreset("Fantasy illustration");
    canvas.setDescription(example.prompt);
    canvas.setSeed(String(example.seed));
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
        <Dialog.Content
          onEscapeKeyDown={(event) => {
            // A nested panel may still be mounting its own Escape handler.
            // Never let that keystroke also close the workspace underneath it.
            if (loras || library || painting || gallery) {
              event.preventDefault();
              if (loras) setLoras(false);
              else if (library) setLibrary(false);
              else if (gallery) setGallery(false);
            }
          }}
          className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-canvas text-ink outline-none"
        >
          <header className="flex flex-wrap shrink-0 items-center gap-1 md:gap-4 border-b border-line px-4 py-2 md:px-8 md:py-3">
            <button
              className={BUTTON + " min-h-control text-muted hover:text-ink"}
              onClick={back}
            >
              <ArrowLeft size={17} />
              {working ? "Stop and return" : "Back to chat"}
            </button>
            <button
              disabled={working}
              title="Draw a layout or edit an image"
              className={ROW + " w-auto! text-ember!"}
              onClick={() => paint(true)}
            >
              <Paintbrush size={16} />
              Paint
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
            <button
              className={ROW + " w-auto! text-muted!"}
              disabled={working || busy || save.isPending}
              onClick={() => setGallery(true)}
            >
              <History size={16} />
              History
            </button>
            {gallery && (
              <Gallery
                transfer={transfer}
                canvas={canvas}
                close={() => setGallery(false)}
              />
            )}
            <Dialog.Title className="ml-auto font-display text-2xl font-semibold">
              Canvas
            </Dialog.Title>
            {generating && (
              <button className={BUTTON} onClick={close}>
                Run in background
              </button>
            )}
            {generating && <Load />}
          </header>
          {canvas.session.error && <p role="alert">{canvas.session.error}</p>}
          <Dialog.Description className="sr-only">
            Generate an image on this device and save it as a PNG.
          </Dialog.Description>
          <div className="mx-auto my-auto grid w-full max-w-6xl grid-cols-[minmax(0,1fr)_minmax(18rem,37%)] items-center gap-5 p-5 md:gap-10 md:p-8 lg:gap-16 lg:p-12">
            {painting && <Paint canvas={canvas} close={() => paint(false)} />}
            <figure className="mx-auto w-full max-w-[min(32rem,calc(100dvh-12rem))]">
              <div className="relative aspect-square">
                <img
                  src={
                    result
                      ? "data:image/png;base64," + result.png
                      : canvas.reference
                        ? uri(canvas.reference.reference)
                        : "/lantern.png"
                  }
                  alt={
                    result?.prompt ??
                    (canvas.reference ? "Painted reference" : undefined) ??
                    "Example from DreamShaper. " + example.prompt
                  }
                  className="size-full rounded-xl object-contain"
                />
                {generating && (
                  <div
                    role="status"
                    className="absolute inset-0 grid place-items-center rounded-xl bg-black/65 text-sm font-medium"
                  >
                    <div>
                      <Hearth compact activity="draw" />
                      {canvas.total > 1 && (
                        <p>
                          Variation {canvas.position} of{" "}
                          {generate.variables?.length}
                        </p>
                      )}
                      <Timer />
                    </div>
                  </div>
                )}
              </div>
              <figcaption className="mt-2 flex flex-wrap items-center justify-between gap-x-3 text-caption text-muted">
                {result ? (
                  <>
                    <Favourite
                      settings={canvas.settings}
                      id={result.id}
                      disabled={working}
                    />
                    <span>
                      {result.model_name} ·{" "}
                      {result.lora_name && result.lora_name + " · "}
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
                ) : canvas.reference ? (
                  <span>
                    Reference ·{" "}
                    {canvas.reference.mask ? "masked" : "full image"}
                  </span>
                ) : (
                  <>
                    <span>{"DreamShaper 8 LCM"} · Example</span>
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
              <div className="my-2 flex flex-wrap items-center gap-3 text-sm">
                <button
                  disabled={working}
                  className={BUTTON + " text-ember min-h-control"}
                  onClick={() => paint(true)}
                >
                  <Paintbrush size={16} />
                  {canvas.reference ? "Edit reference" : "Paint reference"}
                </button>
                {canvas.reference && (
                  <>
                    <img
                      className="size-10 rounded object-contain"
                      src={uri(canvas.reference.reference)}
                      alt="Active guide"
                    />
                    <button
                      className={BUTTON}
                      disabled={working}
                      onClick={() => canvas.setReference(undefined)}
                    >
                      Remove reference
                    </button>
                  </>
                )}
              </div>
              {canvas.changed && (
                <p role="alert">
                  Dimensions changed. Edit and reapply your reference to resize
                  it.
                </p>
              )}
              <Extras canvas={canvas} />
              {canvas.failed.map(({ request, error }) => (
                <p
                  key={request.seed}
                  role="alert"
                  className="text-sm break-words"
                >
                  {error}{" "}
                  <button
                    className={BUTTON}
                    disabled={working || !!canvas.changed}
                    onClick={() => generate.mutate([request])}
                  >
                    Retry seed {request.seed}
                  </button>
                </p>
              ))}
              {canvas.jobError && (
                <p role="alert">
                  Queue recovery unavailable · {canvas.jobError}
                </p>
              )}
              {canvas.resume && !generating && (
                <p>
                  Interrupted batch · {canvas.resume.requests.length} remaining{" "}
                  <button
                    className={BUTTON}
                    disabled={working}
                    onClick={canvas.restart}
                  >
                    Restart unfinished images
                  </button>
                  <button className={BUTTON} onClick={canvas.discard}>
                    Discard queue
                  </button>
                </p>
              )}
              {generating && (
                <div>
                  {canvas.elapsed}s elapsed{" "}
                  {canvas.position > 1 &&
                    " · about " +
                      Math.round(
                        (canvas.elapsed / (canvas.position - 1)) *
                          ((generate.variables?.length ?? 0) -
                            canvas.position +
                            1),
                      ) +
                      "s left"}
                  {(generate.variables?.length ?? 0) > 1 && (
                    <button className={BUTTON} onClick={canvas.togglePause}>
                      {canvas.paused
                        ? "Resume batch"
                        : "Pause after current image"}
                    </button>
                  )}
                </div>
              )}
              {generating &&
                generate.variables?.slice(canvas.position).map((r, i) => (
                  <span key={r.seed}>
                    {i > 0 && (
                      <button
                        className={BUTTON}
                        onClick={() => canvas.promote(canvas.position + i)}
                      >
                        Move earlier
                      </button>
                    )}
                    <button
                      key={r.seed}
                      type="button"
                      className={BUTTON + " text-caption"}
                      onClick={(e) => {
                        canvas.skip(canvas.position + i);
                        e.currentTarget.disabled = true;
                      }}
                    >
                      Skip queued seed {r.seed}
                    </button>
                  </span>
                ))}
              {canvas.openVariation.error && (
                <p role="alert">{String(canvas.openVariation.error)}</p>
              )}
              {canvas.batch.length > 1 && (
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {canvas.batch.map((item, i) => (
                    <button
                      key={item.seed}
                      disabled={generating || canvas.openVariation.isPending}
                      aria-label={"Show variation " + (i + 1)}
                      aria-pressed={result?.seed === item.seed}
                      className={BUTTON + " aria-pressed:ring-2 ring-ember"}
                      onClick={() => canvas.show(item)}
                    >
                      <img
                        className="aspect-square w-full object-contain"
                        src={"data:image/png;base64," + item.png}
                        alt={String(item.seed)}
                      />
                    </button>
                  ))}
                </div>
              )}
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
                        type="button"
                        aria-label={"Turn off " + canvas.community.title}
                        onClick={() => canvas.clearCommunity()}
                      >
                        <span className="truncate">
                          {canvas.community.title}
                        </span>{" "}
                        ×
                      </button>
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
                    model.id === "dreamshaper" && (
                      <QuickDraft
                        checked={canvas.quick}
                        change={canvas.setQuick}
                      />
                    )}
                  {ready && <Generation canvas={canvas} />}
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
                        ? canvas.settings.has(result.id)
                          ? "Saved in Favourites."
                          : "Saved in History. Star this image to keep it."
                        : dimensions(canvas) + " PNG · Runs on this device"}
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
