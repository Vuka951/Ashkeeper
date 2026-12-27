import { videoSize } from "../../lib/utils/weatherAnimation";
import InsertImage from "./InsertImage";
import {
  snapshotMask,
  putMask,
  editSeed,
} from "../../lib/utils/pixelSelection";
import PrecisionTools from "./PrecisionTools";
import AnimateImage from "./AnimateImage";
import PortraitLock from "./PortraitLock";
import { ProjectContext } from "../../lib/queries/projects";
import { useContext } from "react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import {
  ZoomIn,
  RectangleHorizontal,
  CircleDashed,
  FlipHorizontal,
  Stamp,
  Brush,
  Crop,
  Eraser,
  ImagePlus,
  ImageMinus,
  Scaling,
  ScanEye,
  Undo2,
  Redo2,
  WandSparkles,
  Save,
  Focus,
  X,
  RotateCcw,
} from "lucide-react";
import {
  ACTION,
  BUTTON,
  ICON,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { imageScene } from "../../lib/utils/mediaPlan";
import {
  readChoices,
  type ImageInventory,
} from "../../lib/utils/toolPreferences";
import {
  cropArea,
  patchBounds,
  blendSelection,
  removeDust,
  refineMask,
  patchSize,
  sharpen,
  type XY,
} from "../../lib/utils/retouch";
import { renderImage } from "../../lib/queries/useCanvas";
import type { Picture } from "../../lib/types/chat";
import { surface } from "../canvas/Drawing";

const png = (s: HTMLCanvasElement) => s.toDataURL().split(",")[1];
async function load(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
const uri = (data: string) => "data:image/png;base64," + data;

async function generate(
  base: HTMLCanvasElement,
  selection: HTMLCanvasElement,
  prompt: string,
  seed: number,
  denoise = 0.87,
) {
  const status = await invoke<ImageInventory & { ready: boolean }>(
    "canvas_status",
  );
  if (!status.ready)
    throw Error("Install a Canvas image model to fill selected areas.");
  const scene = imageScene(
    { type: "image", engine: readChoices().image, prompt, seconds: 1 },
    prompt,
    seed,
    status.installed,
    status.checkpoints,
  );
  const { left, top, w, h } = patchBounds(
      selection.getContext("2d")!.getImageData(0, 0, base.width, base.height)
        .data,
      base.width,
      base.height,
    ),
    size = patchSize(w, h);
  const image = surface(...size),
    mask = surface(...size);
  const c = image.getContext("2d")!,
    m = mask.getContext("2d")!;
  c.fillStyle = "#ccc";
  c.fillRect(0, 0, ...size);
  c.drawImage(base, left, top, w, h, 0, 0, ...size);
  m.fillStyle = "black";
  m.fillRect(0, 0, ...size);
  m.drawImage(selection, left, top, w, h, 0, 0, ...size);
  const controls = {
    reference: png(image),
    mask: png(mask),
    denoise,
    size,
  };
  const result = await renderImage(
    {
      ...scene,
      controls,
    },
    true,
  );
  if (!result) throw Error("Fill stopped.");
  const patch = surface(w, h),
    p = patch.getContext("2d")!;
  p.drawImage(await load(uri(result.png)), 0, 0, w, h);
  p.globalCompositeOperation = "destination-in";
  p.drawImage(selection, -left, -top);
  const out = surface(base.width, base.height),
    ctx = out.getContext("2d")!;
  ctx.drawImage(base, 0, 0);
  ctx.drawImage(patch, left, top);
  return out;
}

type Props = {
  temporary?: boolean;
  src: string;
  prompt: string;
  sourceScene?: import("../../lib/queries/useCanvas").Scene;
  onPost?: (p: Picture) => void;
  onUse?: (p: Picture) => void;
};
export default function ImageEditor({
  src,
  prompt,
  close,
  onUse,
  onPost,
  sourceScene,
  temporary = true,
}: Props & { close: () => void }) {
  const [animating, animate] = useState<{
    image: HTMLCanvasElement;
    mask?: HTMLCanvasElement;
  }>();
  const [redo, remember] = useState<HTMLCanvasElement[]>([]);
  const [history, update] = useState<HTMLCanvasElement[]>([]);
  const [error, warn] = useState("");
  const [before, compare] = useState(false);
  const [tool, choose] = useState("Brush");
  const [zoom, magnify] = useState(false);
  const [seedText, enterSeed] = useState("");
  const [lastSeed, rememberSeed] = useState<number>();
  const [strength, weight] = useState(0.48);
  const project = useContext(ProjectContext);
  const [references, expand] = useState(false);
  const [sample, sampleAt] = useState<XY>();
  const [radius, resize] = useState(16);
  const [savedMask, saveMask] = useState<Uint8Array>();
  const [marked, mark] = useState(false);
  const [text, set] = useState("");
  const shown = useRef<HTMLCanvasElement>(null),
    overlay = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; at: XY; offset?: XY } | null>(null);
  const base = history.at(-1);
  useEffect(() => {
    let active = true;
    load(src)
      .then((img) => {
        if (!active) return;
        const layer = surface(img.naturalWidth, img.naturalHeight);
        layer.getContext("2d")!.drawImage(img, 0, 0);
        remember([]);
        update([layer]);
      })
      .catch(() => {
        if (active) warn("Cannot load the original image.");
      });
    return () => {
      active = false;
    };
  }, [src]);
  function exactMask(
    mask: HTMLCanvasElement,
    operation: GlobalCompositeOperation,
  ) {
    const ctx = overlay.current!.getContext("2d")!;
    ctx.save();
    ctx.globalCompositeOperation = operation;
    ctx.drawImage(mask, 0, 0);
    ctx.restore();
    const filled = ctx
      .getImageData(0, 0, mask.width, mask.height)
      .data.some((v, i) => i % 4 === 3 && v > 0);
    drag.current = null;
    sampleAt(undefined);
    mark(filled);
    choose("Brush");
    work.reset();
    warn(filled ? "" : "The combined selection is empty.");
  }
  function invert() {
    const layer = overlay.current!,
      c = layer.getContext("2d")!;
    c.globalCompositeOperation = "xor";
    c.fillStyle = "white";
    c.fillRect(0, 0, layer.width, layer.height);
    c.globalCompositeOperation = "source-over";
    mark(
      c
        .getImageData(0, 0, layer.width, layer.height)
        .data.some((v, i) => i % 4 === 3 && v > 0),
    );
  }
  function adjust(mode: "grow" | "feather" | "shrink") {
    const layer = overlay.current!,
      ctx = layer.getContext("2d")!;
    const mask = ctx.getImageData(0, 0, layer.width, layer.height);
    refineMask(mask.data, layer.width, layer.height, mode);
    ctx.putImageData(mask, 0, 0);
    mark(mask.data.some((v, i) => i % 4 === 3 && v > 0));
  }
  function clear() {
    const layer = overlay.current!;
    layer.getContext("2d")!.clearRect(0, 0, layer.width, layer.height);
    sampleAt(undefined);
    mark(false);
    drag.current = null;
  }
  useEffect(() => {
    if (!base) return;
    const layer = shown.current!;
    layer.getContext("2d")!.clearRect(0, 0, base.width, base.height);
    layer.getContext("2d")!.drawImage(base, 0, 0);
    clear();
    saveMask(undefined);
  }, [base]);
  function push(next: HTMLCanvasElement) {
    remember([]);
    update((list) => [...list.slice(-4), next]);
    compare(false);
    warn("");
  }
  const work = useMutation({
    mutationFn: async (op: string) => {
      const { width: w, height: h } = base!;
      if (op === "Save") {
        const saved = await invoke<boolean>("export_media", {
          kind: "png",
          data: png(base!),
        });
        return saved ? "Copy saved" : "";
      }
      if (op === "Subject") {
        const img = await load(
          uri(await invoke<string>("cutout", { image: png(base!) })),
        );
        const next = surface(w, h);
        next.getContext("2d")!.drawImage(img, 0, 0, w, h);
        push(next);
        return "";
      }
      const seed = editSeed(seedText);
      if (op === "Restore" || op === "Reference" || op === "Keep") {
        const mask = surface(w, h),
          c = mask.getContext("2d")!;
        if (op === "Restore" && marked) c.drawImage(overlay.current!, 0, 0);
        else {
          c.fillStyle = "white";
          c.fillRect(0, 0, w, h);
          if (op === "Keep") {
            const selection = overlay.current!;
            patchBounds(
              selection.getContext("2d")!.getImageData(0, 0, w, h).data,
              w,
              h,
            );
            c.globalCompositeOperation = "destination-out";
            c.drawImage(selection, 0, 0);
          }
        }
        const restore = op === "Restore";
        push(
          await generate(
            base!,
            mask,
            restore
              ? "Restore fine detail, clean sharp edges, natural texture, faithful colors. " +
                  (text.trim() || prompt)
              : text.trim(),
            seed,
            restore ? 0.3 : strength,
          ),
        );
      } else if (op === "Expand") {
        const x = Math.ceil(w / 8),
          y = Math.ceil(h / 8),
          ref = surface(w + 2 * x, h + 2 * y),
          mask = surface(ref.width, ref.height);
        const c = ref.getContext("2d")!,
          m = mask.getContext("2d")!;
        for (const i of [-1, 0, 1])
          for (const j of [-1, 0, 1]) {
            c.save();
            c.translate(x + (i > 0 ? 2 * w : 0), y + (j > 0 ? 2 * h : 0));
            c.scale(i ? -1 : 1, j ? -1 : 1);
            c.drawImage(base!, 0, 0);
            c.restore();
          }
        m.fillStyle = "white";
        m.fillRect(0, 0, ref.width, ref.height);
        m.clearRect(x, y, w, h);
        push(await generate(ref, mask, text.trim() || prompt, seed));
      } else {
        const selection = overlay.current!;
        const request =
          op === "Remove"
            ? "Uninterrupted surrounding background, seamless natural texture, empty area, no objects"
            : text.trim();
        push(await generate(base!, selection, request, seed));
      }
      rememberSeed(seed);
      return "Generated edit · seed " + seed;
    },
  });
  const busy = work.isPending;
  function move(e: PointerEvent<HTMLCanvasElement>, finish = false) {
    const layer = e.currentTarget;
    const rect = layer.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * layer.width) / rect.width,
      y = ((e.clientY - rect.top) * layer.height) / rect.height;
    if (e.type === "pointerdown") {
      if (drag.current || e.button !== 0 || busy) return;
      if (tool === "Clone stamp" && !sample) {
        sampleAt([x, y]);
        return;
      }
      layer.setPointerCapture(e.pointerId);
      drag.current = {
        id: e.pointerId,
        at: [x, y],
        offset: sample ? [x - sample[0], y - sample[1]] : undefined,
      };
      work.reset();
      warn("");
    }
    if (drag.current?.id !== e.pointerId || busy) return;
    const [u, v] = drag.current.at,
      c = layer.getContext("2d")!;
    c.fillStyle = c.strokeStyle = "white";
    if (tool === "Clone stamp" && sample) {
      // Always sample the unedited layer. Overlapping copies cannot feed back.
      const display = shown.current!.getContext("2d")!;
      const dx = x - u,
        dy = y - v,
        steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / radius));
      const [sx, sy] = drag.current.offset!;
      for (let i = 0; i <= steps; i++) {
        const a = u + (dx * i) / steps,
          b = v + (dy * i) / steps;
        display.save();
        display.beginPath();
        display.arc(a, b, radius, 0, Math.PI * 2);
        display.clip();
        display.drawImage(base!, sx, sy);
        display.restore();
      }

      drag.current.at = [x, y];
      if (finish) {
        const copy = surface(layer.width, layer.height);
        copy.getContext("2d")!.drawImage(shown.current!, 0, 0);
        push(copy);
      }
    } else if (tool === "Rectangle" || tool === "Ellipse") {
      c.clearRect(0, 0, layer.width, layer.height);
      if (tool === "Ellipse") {
        c.beginPath();
        c.ellipse(
          (u + x) / 2,
          (v + y) / 2,
          Math.abs(x - u) / 2,
          Math.abs(y - v) / 2,
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      } else c.fillRect(u, v, x - u, y - v);
      mark(Math.abs(x - u) > 0 && Math.abs(y - v) > 0);
      if (finish) choose("Brush");
    } else if (tool === "Crop") {
      c.clearRect(0, 0, layer.width, layer.height);
      c.fillRect(u, v, x - u, y - v);
      if (finish) {
        const box = cropArea([u, v], [x, y], layer.width, layer.height);
        clear();
        if (!box) {
          warn("Drag a larger crop.");
          return;
        }
        const { w, h, left, top } = box;
        const next = surface(w, h);
        next.getContext("2d")!.drawImage(base!, -left, -top);
        push(next);
        choose("Brush");
      }
    } else {
      c.globalCompositeOperation =
        tool === "Eraser" ? "destination-out" : "source-over";
      c.lineWidth = 2 * radius;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(u, v);
      c.lineTo(x + 0.001, y);
      c.stroke();
      c.globalCompositeOperation = "source-over";
      drag.current.at = [x, y];
      mark(
        !finish ||
          tool !== "Eraser" ||
          c
            .getImageData(0, 0, layer.width, layer.height)
            .data.some((v, i) => i % 4 === 3 && v > 0),
      );
    }
    if (finish) drag.current = null;
  }
  function enhance(scale: number, dust = false) {
    const next = surface(base!.width * scale, base!.height * scale),
      c = next.getContext("2d")!;
    c.imageSmoothingQuality = "high";
    c.drawImage(base!, 0, 0, next.width, next.height);
    const image = c.getImageData(0, 0, next.width, next.height);
    const original = marked && scale === 1 ? image.data.slice() : undefined;
    (dust ? removeDust : sharpen)(image.data, next.width, next.height);
    if (original)
      blendSelection(
        image.data,
        original,
        overlay
          .current!.getContext("2d")!
          .getImageData(0, 0, next.width, next.height).data,
      );
    c.putImageData(image, 0, 0);
    push(next);
    work.reset();
  }
  function copy(base: HTMLCanvasElement, submit: (p: Picture) => void) {
    const encoded = png(base);
    if (encoded.length > 12000000 || Math.max(base.width, base.height) > 2048) {
      warn("This copy is too large for chat. Crop it or save the edited PNG.");
      return;
    }
    const scene = sourceScene && {
      description: prompt,
      prompt,
      model_name: sourceScene.model_name,
      variant: sourceScene.variant,
      checkpoint: sourceScene.checkpoint,
      preset: sourceScene.preset,
      seed: sourceScene.seed,
      quick: false,
      project: sourceScene.project,
      controls: { size: [base.width, base.height] as [number, number] },
    };
    const ratio = Math.min(1, 144 / max),
      small = surface(
        Math.max(1, Math.round(base.width * ratio)),
        Math.max(1, Math.round(base.height * ratio)),
      );
    small.getContext("2d")!.drawImage(base, 0, 0, small.width, small.height);
    submit({
      canvas: scene
        ? { description: prompt, prompt, settings: "Edited copy", scene }
        : undefined,
      id: crypto.randomUUID(),
      png: encoded,
      thumb: small.toDataURL(),
      name: "Edited image.png",
    });
  }
  const max = base ? Math.max(base.width, base.height) : 0;
  return (
    <section
      aria-label="Image editor"
      className="space-y-2 rounded-xl border border-edge bg-raised p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-muted">
          {before
            ? "Original"
            : base
              ? base.width + " × " + base.height
              : "Opening…"}
        </span>
        <div className="flex gap-1">
          <button
            className={ICON + " aria-pressed:text-ember"}
            title="Zoom in for precision"
            aria-label="Zoom in for precision"
            aria-pressed={zoom}
            disabled={!base || busy || before}
            onClick={() => magnify(!zoom)}
          >
            <ZoomIn size={18} />
          </button>
          <button
            className={ICON}
            title="Compare with original"
            aria-label="Compare with original"
            aria-pressed={before}
            onClick={() => compare(!before)}
            disabled={!base || busy}
          >
            <ScanEye size={18} />
          </button>
          <button
            className={ICON}
            title="Undo last edit"
            aria-label="Undo last edit"
            disabled={history.length < 2 || busy}
            onClick={() => {
              remember([...redo, base!]);
              update(history.slice(0, -1));
              compare(false);
              work.reset();
            }}
          >
            <Undo2 size={18} />
          </button>
          <button
            className={ICON}
            title="Redo last edit"
            aria-label="Redo last edit"
            disabled={!redo.length || busy}
            onClick={() => {
              update([...history, redo.at(-1)!]);
              remember(redo.slice(0, -1));
              compare(false);
              work.reset();
            }}
          >
            <Redo2 size={18} />
          </button>
          <button
            className={ICON}
            title="Close and discard unsaved edits"
            aria-label="Close image editor"
            disabled={busy}
            onClick={close}
          >
            <X size={18} />
          </button>
        </div>
      </div>
      {base && (
        <>
          {before && (
            <img src={src} alt="Original" className="max-h-96 rounded-lg" />
          )}
          <div
            className={
              before
                ? "hidden"
                : "max-h-96 max-w-full overflow-auto rounded-lg bg-canvas"
            }
          >
            <div
              className={zoom ? "relative w-max" : "relative w-fit max-w-full"}
            >
              <canvas
                width={base.width}
                height={base.height}
                className={
                  zoom ? "block max-w-none" : "block max-h-96 max-w-full"
                }
                style={zoom ? { width: base.width * 2 } : undefined}
                ref={shown}
              />
              <canvas
                className="absolute inset-0 h-full w-full cursor-crosshair touch-none opacity-65"
                ref={overlay}
                width={base.width}
                height={base.height}
                aria-label="Paint selection"
                onPointerDown={(e) => move(e)}
                onPointerMove={(e) => move(e)}
                onPointerUp={(e) => move(e, true)}
                onLostPointerCapture={() => {
                  if (drag.current && tool === "Clone stamp") {
                    const c = shown.current!.getContext("2d")!;
                    c.clearRect(0, 0, base.width, base.height);
                    c.drawImage(base, 0, 0);
                    clear();
                  }
                  if (drag.current && tool === "Crop") clear();
                  drag.current = null;
                }}
              />
            </div>
          </div>
          <fieldset className="min-w-0 space-y-2" disabled={busy || before}>
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ["Brush", Brush, "Mark an area to regenerate"],
                  ["Eraser", Eraser, "Erase part of the selection"],
                  [
                    "Rectangle",
                    RectangleHorizontal,
                    "Drag a rectangular selection",
                  ],
                  ["Ellipse", CircleDashed, "Drag an oval selection"],
                  [
                    "Clone stamp",
                    Stamp,
                    "Choose a source then paint a copy onto scratches",
                  ],
                  ["Crop", Crop, "Drag a box to crop the copy"],
                ] as const
              ).map(([name, Icon, tip]) => (
                <button
                  key={name}
                  title={tip}
                  aria-label={name}
                  className={
                    ICON + " aria-pressed:bg-hover aria-pressed:text-ember"
                  }
                  aria-pressed={tool === name}
                  onClick={() => {
                    if (
                      name === "Crop" ||
                      name === "Clone stamp" ||
                      tool === "Clone stamp"
                    )
                      clear();
                    choose(name);
                  }}
                >
                  <Icon size={17} />
                </button>
              ))}
              {["Brush", "Eraser", "Clone stamp"].includes(tool) &&
                [2, 6, 16, 36].map((r, i) => (
                  <button
                    key={r}
                    title={"Brush radius " + r + " px"}
                    aria-label={"Brush radius " + r + " px"}
                    className={
                      ICON + " aria-pressed:bg-hover aria-pressed:text-ember"
                    }
                    aria-pressed={radius === r}
                    onClick={() => resize(r)}
                  >
                    <span
                      className="rounded-full bg-current"
                      style={{ width: 4 + i * 5, height: 4 + i * 5 }}
                    />
                  </button>
                ))}
              {marked && (
                <>
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    title="Extend the selection by two pixels"
                    onClick={() => adjust("grow")}
                  >
                    Grow 2 px
                  </button>
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    title="Remove two pixels along the inside edge"
                    onClick={() => adjust("shrink")}
                  >
                    Shrink 2 px
                  </button>
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    title="Keep one mask in memory until the image changes"
                    onClick={() =>
                      saveMask(snapshotMask(overlay.current!.getContext("2d")!))
                    }
                  >
                    {savedMask ? "Update stored mask" : "Store mask"}
                  </button>
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    title="Soften the inside edge without touching unselected pixels"
                    onClick={() => adjust("feather")}
                  >
                    Feather inward
                  </button>
                </>
              )}
              {savedMask && (
                <button
                  type="button"
                  className={BUTTON + " min-h-control text-ember"}
                  onClick={() => {
                    clear();
                    putMask(overlay.current!.getContext("2d")!, savedMask);
                    mark(true);
                    choose("Brush");
                    warn("");
                  }}
                >
                  Recall mask
                </button>
              )}
              <button
                className={ICON}
                title="Select everything outside the marked area"
                aria-label="Invert selection"
                disabled={!marked}
                onClick={invert}
              >
                <FlipHorizontal size={16} />
              </button>
              <button
                title="Clear selection"
                aria-label="Clear selection"
                className={ICON}
                disabled={!marked && !sample}
                onClick={clear}
              >
                <RotateCcw size={16} />
              </button>
            </div>
            <p className="text-muted text-caption">
              {tool === "Clone stamp"
                ? sample
                  ? "Paint over the imperfection."
                  : "Click a clean source area."
                : tool === "Rectangle" || tool === "Ellipse"
                  ? "Drag to select. Refine with the brush or eraser."
                  : tool === "Crop"
                    ? "Drag a box to crop."
                    : "Brush over an area to replace or remove it."}
            </p>
            <PrecisionTools
              key={base.width + "x" + base.height}
              image={base}
              marked={marked}
              select={exactMask}
              apply={(image) => {
                push(image);
                work.reset();
              }}
            />
            {marked && (
              <InsertImage
                base={base}
                mask={() => overlay.current!}
                apply={(image) => {
                  push(image);
                  work.reset();
                }}
              />
            )}
            <label className="block">
              Replace with
              <input
                className={LABELED_FIELD}
                maxLength={800}
                value={text}
                placeholder="A lantern beside the door"
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <details>
              <summary className="cursor-pointer text-ember">
                Repeat an AI edit
              </summary>
              <label className="block mt-2">
                Edit seed
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Random each time"
                  className={LABELED_FIELD}
                  value={seedText}
                  onChange={(e) => enterSeed(e.target.value)}
                />
              </label>
              <p className="text-muted">
                Use the same image, mask, model and instructions for similar
                results. This seed applies to generated edits only.
              </p>
              <div className="flex flex-wrap gap-x-3">
                {lastSeed !== undefined && (
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => enterSeed(String(lastSeed))}
                  >
                    Reuse seed {lastSeed}
                  </button>
                )}
                {sourceScene && sourceScene.seed <= 2147483647 && (
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => enterSeed(String(sourceScene.seed))}
                  >
                    Use source seed
                  </button>
                )}
                {seedText && (
                  <button
                    type="button"
                    className={BUTTON + " min-h-control text-ember"}
                    onClick={() => enterSeed("")}
                  >
                    Use random seeds
                  </button>
                )}
              </div>
            </details>
            <details onToggle={(e) => expand(e.currentTarget.open)}>
              <summary
                className="cursor-pointer text-ember"
                title="Use the current pixels as a reference for your description"
              >
                Character reference
              </summary>
              <div className="flex flex-wrap items-center gap-x-3">
                {(
                  [
                    ["Strong", 0.3],
                    ["Balanced", 0.48],
                    ["Loose", 0.75],
                  ] as const
                ).map(([name, value]) => (
                  <button
                    key={name}
                    className={
                      BUTTON + " min-h-control aria-pressed:text-ember"
                    }
                    aria-label={name + " reference"}
                    aria-pressed={strength === value}
                    title={name + " resemblance to this image"}
                    onClick={() => weight(value)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-3 text-ember">
                <button
                  className={BUTTON + " min-h-control"}
                  disabled={!text.trim()}
                  title="Redraw from this picture using your description above"
                  onClick={() => work.mutate("Reference")}
                >
                  Use full image
                </button>
                <button
                  className={BUTTON + " min-h-control"}
                  disabled={!text.trim() || !marked}
                  title="Brush over the subject to preserve those pixels and redraw the background"
                  onClick={() => work.mutate("Keep")}
                >
                  Keep subject
                </button>
              </div>
              <p className="text-muted">
                Brush over the subject to keep it unchanged.
              </p>
              {project && !temporary && references && (
                <PortraitLock
                  key={project.id}
                  project={project.id}
                  base={base}
                  selection={() => (marked ? overlay.current : null)}
                  strength={strength}
                />
              )}
            </details>
            <div className="flex flex-wrap gap-x-3 text-ember">
              <button
                className={BUTTON + " min-h-control"}
                title="Repair isolated bright and dark specks locally, inside the selection if marked"
                onClick={() => enhance(1, true)}
              >
                Remove dust
              </button>
              <button
                className={BUTTON + " min-h-control"}
                title="Regenerate detail gently from your original or description"
                onClick={() => work.mutate("Restore")}
              >
                Restore {marked ? "selection" : "image"}
              </button>
              <button
                className={BUTTON + " min-h-control"}
                title="Generate the described detail inside the selection"
                disabled={!marked || !text.trim()}
                onClick={() => work.mutate("Fill")}
              >
                <WandSparkles size={16} />
                Replace
              </button>
              <button
                className={BUTTON + " min-h-control"}
                title="Generate background over the selection"
                disabled={!marked}
                onClick={() => work.mutate("Remove")}
              >
                <ImageMinus size={16} />
                Remove
              </button>
              <button
                className={BUTTON + " min-h-control"}
                disabled={max > 1536}
                title="Generate a border using your description or original prompt"
                onClick={() => work.mutate("Expand")}
              >
                <ImagePlus size={16} />
                Expand
              </button>
              {navigator.userAgent.includes("Mac") && (
                <button
                  className={BUTTON + " min-h-control"}
                  title="Isolate the foreground with macOS 14 or newer"
                  onClick={() => work.mutate("Subject")}
                >
                  Cut out
                </button>
              )}
              <button
                className={BUTTON + " min-h-control"}
                title="Sharpen only the marked area, or the whole image"
                onClick={() => enhance(1)}
              >
                <Focus size={16} />
                Sharpen
              </button>
              <button
                className={BUTTON + " min-h-control"}
                title="Double dimensions using interpolation and sharpening, up to 2048 px"
                disabled={max > 1024}
                onClick={() => enhance(2)}
              >
                <Scaling size={16} />
                2×
              </button>
            </div>
            {animating && (
              <AnimateImage {...animating} close={() => animate(undefined)} />
            )}
            <div className="flex flex-wrap gap-2">
              <button
                className={ACTION}
                title="Export a copy and keep the original"
                onClick={() => work.mutate("Save")}
              >
                <Save size={16} />
                Save edited PNG
              </button>
              <button
                type="button"
                className={BUTTON + " min-h-control text-ember"}
                onClick={() => {
                  const mask = marked
                    ? surface(...videoSize(base.width, base.height))
                    : undefined;
                  if (mask)
                    mask
                      .getContext("2d")!
                      .drawImage(
                        overlay.current!,
                        0,
                        0,
                        mask.width,
                        mask.height,
                      );
                  animate({ image: base, mask });
                }}
              >
                Animate image
              </button>
              {onPost && (
                <button
                  className={BUTTON + " min-h-control text-ember"}
                  title="Keep this version in the conversation alongside the original"
                  disabled={before}
                  onClick={() => copy(base, onPost)}
                >
                  Add copy to chat
                </button>
              )}
              {onUse && (
                <button
                  className={BUTTON + " min-h-control"}
                  onClick={() => {
                    copy(base, onUse);
                  }}
                >
                  Attach copy
                </button>
              )}
            </div>
          </fieldset>
        </>
      )}
      {busy && <p role="status">Working locally…</p>}
      {work.data && <p role="status">{work.data}</p>}
      {(work.error || error) && (
        <p role="alert">{String(work.error || error)}</p>
      )}
    </section>
  );
}
