import { readWork, writeWork } from "../../lib/queries/work";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import Sheet from "../shared/Sheet";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { CanvasState } from "../../lib/queries/useCanvas";
import { dimensions } from "./Generation";

const palette = [
  "#f7f1df",
  "#202725",
  "#7b7770",
  "#4b382b",
  "#ae7b51",
  "#dfbd82",
  "#243f38",
  "#54704c",
  "#95af68",
  "#92c5d8",
  "#435e91",
  "#e66b4b",
  "#ffd66d",
  "#936789",
];
const tools = ["Brush", "Line", "Rectangle", "Erase", "Mask", "Unmask"];
type Point = [number, number];
type Step = { layer: HTMLCanvasElement; pixels: ImageData };
export const uri = (data: string) => "data:image/png;base64," + data;
export async function picture(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
function snapshot(layer: HTMLCanvasElement): Step {
  return {
    layer,
    pixels: layer
      .getContext("2d")!
      .getImageData(0, 0, layer.width, layer.height),
  };
}
export default function Paint({
  canvas: a,
  close,
}: {
  canvas: CanvasState;
  close: () => void;
}) {
  const [w, h] = dimensions(a).split(" × ").map(Number);
  const base = useRef<HTMLCanvasElement>(null),
    mask = useRef<HTMLCanvasElement>(null),
    upload = useRef<HTMLInputElement>(null);
  const [color, tint] = useState(palette[6]),
    [tool, choose] = useState(tools[0]),
    [size, resize] = useState(24),
    [strength, change] = useState(a.reference?.denoise ?? 0.65);
  const [error, fail] = useState(""),
    [busy, wait] = useState(true);
  const [past, history] = useState<Step[]>([]),
    [future, redo] = useState<Step[]>([]);
  const drag = useRef<{
    start: Point;
    last: Point;
    before: Step;
    id: number;
  } | null>(null);
  function save(layer: HTMLCanvasElement) {
    const step = snapshot(layer);
    history((p) => [...p.slice(-9), step]);
    redo([]);
    return step;
  }
  const draftKey = "paint:" + w + "x" + h;
  function autosave() {
    if (!base.current || !mask.current) return;
    void writeWork(a.scope, draftKey, {
      base: base.current.toDataURL(),
      mask: mask.current.toDataURL(),
      strength,
    }).catch((e) => fail(String(e)));
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !(e.ctrlKey || e.metaKey) ||
        !["z", "y"].includes(e.key.toLowerCase()) ||
        drag.current ||
        e.target instanceof HTMLInputElement
      )
        return;
      e.preventDefault();
      travel(e.key.toLowerCase() === "z" && !e.shiftKey);
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function travel(previous: boolean) {
    const item = (previous ? past : future).at(-1);
    if (!item) return;
    (previous ? redo : history)((p) => [...p, snapshot(item.layer)]);
    (previous ? history : redo)((p) => p.slice(0, -1));
    item.layer.getContext("2d")!.putImageData(item.pixels, 0, 0);
    autosave();
  }
  function fill(layer: HTMLCanvasElement, paint: string) {
    const ctx = layer.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = paint;
    ctx.fillRect(0, 0, w, h);
  }
  useEffect(() => {
    let alive = true;
    async function setup() {
      const draft = await readWork<{
        base: string;
        mask: string;
        strength: number;
      }>(a.scope, draftKey);
      if (draft) {
        const [image, overlay] = await Promise.all([
          picture(draft.base),
          picture(draft.mask),
        ]);
        if (!alive) return;
        base.current!.getContext("2d")!.drawImage(image, 0, 0);
        mask.current!.getContext("2d")!.drawImage(overlay, 0, 0);
        change(draft.strength);
        wait(false);
        return;
      }
      const saved = a.reference;
      const img = saved && (await picture(uri(saved.reference)));
      const stencil = saved?.mask && (await picture(uri(saved.mask)));
      if (!alive) return;
      fill(base.current!, palette[0]);
      if (img) base.current!.getContext("2d")!.drawImage(img, 0, 0, w, h);
      if (stencil) {
        const ctx = mask.current!.getContext("2d")!;
        ctx.drawImage(stencil, 0, 0, w, h);
        const v = ctx.getImageData(0, 0, w, h);
        for (let i = 0; i < v.data.length; i += 4) {
          v.data[i + 3] = v.data[i];
          v.data[i + 1] = 60;
          v.data[i + 2] = 20;
        }
        ctx.putImageData(v, 0, 0);
      }
      wait(false);
    }
    void setup().catch((e) => {
      fail(String(e));
      wait(false);
    });
    return () => {
      alive = false;
    };
  }, [a.reference, w, h]);
  async function importImage(src: string, extend = false) {
    wait(true);
    fail("");
    try {
      const img = await picture(src);
      if (!base.current || !mask.current) return;
      save(base.current);
      save(mask.current);
      fill(base.current, palette[0]);
      fill(mask.current, extend ? "#ff3c14" : "transparent");
      const ratio =
        Math.min(w / img.width, h / img.height) * (extend ? 0.72 : 1);
      const width = img.width * ratio,
        height = img.height * ratio,
        x = (w - width) / 2,
        y = (h - height) / 2;
      base.current.getContext("2d")!.drawImage(img, x, y, width, height);
      mask.current.getContext("2d")!.clearRect(x, y, width, height);
      autosave();
    } catch {
      fail("Choose a readable PNG or JPEG.");
    } finally {
      wait(false);
      if (src.startsWith("blob:")) URL.revokeObjectURL(src);
    }
  }
  function position(e: PointerEvent<HTMLCanvasElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * w) / r.width,
      ((e.clientY - r.top) * h) / r.height,
    ];
  }
  const masking = tool === "Mask" || tool === "Unmask";
  function paint(e: PointerEvent<HTMLCanvasElement>) {
    const stroke = drag.current;
    if (!stroke || stroke.id !== e.pointerId) return;
    const [x, y] = position(e);
    const { start, last, before } = stroke;
    const c = before.layer.getContext("2d")!;
    if (tool === "Line" || tool === "Rectangle")
      c.putImageData(before.pixels, 0, 0);
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.lineWidth = size;
    c.strokeStyle = c.fillStyle = masking
      ? "#ff3c14"
      : tool === "Erase"
        ? palette[0]
        : color;
    if (tool === "Unmask") c.globalCompositeOperation = "destination-out";
    if (tool === "Rectangle")
      c.fillRect(start[0], start[1], x - start[0], y - start[1]);
    else {
      c.beginPath();
      c.moveTo(...(tool === "Line" ? start : last));
      c.lineTo(x + 0.001, y);
      c.stroke();
    }
    c.restore();
    stroke.last = [x, y];
  }
  function apply() {
    const stencil = snapshot(mask.current!).pixels;
    let hasMask = false;
    for (let i = 0; i < stencil.data.length; i += 4) {
      const v = stencil.data[i + 3];
      if (v) hasMask = true;
      stencil.data[i] = stencil.data[i + 1] = stencil.data[i + 2] = v;
      stencil.data[i + 3] = 255;
    }
    const layer = document.createElement("canvas");
    layer.width = w;
    layer.height = h;
    layer.getContext("2d")!.putImageData(stencil, 0, 0);
    autosave();
    a.setReference({
      reference: base.current!.toDataURL().split(",")[1],
      mask: hasMask ? layer.toDataURL().split(",")[1] : undefined,
      denoise: strength,
      width: w,
      height: h,
    });
    close();
  }
  return (
    <Sheet
      title="Paint reference"
      description="Sketch the layout in broad shapes. Use a light path between dark trees or draw walls converging toward a doorway."
      wide
      close={close}
    >
      <div className="grid gap-4 text-sm min-[740px]:grid-cols-[1fr_14rem]">
        <div className="min-w-0">
          <div
            className="relative mx-auto overflow-hidden rounded-lg"
            style={{ width: "min(100%, " + (53 * w) / h + "dvh)" }}
          >
            <canvas ref={base} width={w} height={h} className="block w-full" />
            <canvas
              aria-label="Drawing surface"
              ref={mask}
              width={w}
              height={h}
              className="absolute inset-0 w-full touch-none cursor-crosshair opacity-50"
              onPointerDown={(e) => {
                if (busy || drag.current || e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const start = position(e);
                drag.current = {
                  start,
                  last: start,
                  id: e.pointerId,
                  before: save(masking ? mask.current! : base.current!),
                };
                paint(e);
              }}
              onPointerMove={paint}
              onPointerUp={(e) => {
                if (e.pointerId === drag.current?.id) {
                  paint(e);
                  drag.current = null;
                  autosave();
                }
              }}
              onLostPointerCapture={() => (drag.current = null)}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-4">
            <button
              className={BUTTON}
              disabled={!past.length}
              onClick={() => travel(true)}
            >
              Undo
            </button>
            <button
              className={BUTTON}
              disabled={!future.length}
              onClick={() => travel(false)}
            >
              Redo
            </button>
            <button
              className={BUTTON}
              disabled={busy}
              onClick={() => {
                const l = masking ? mask.current! : base.current!;
                save(l);
                fill(l, masking ? "transparent" : palette[0]);
                autosave();
              }}
            >
              Clear {masking ? "mask" : "drawing"}
            </button>
            <span className="text-caption text-muted">
              {w} × {h}
            </span>
          </div>
          <p className="mt-2 text-caption text-muted">
            Red marks areas to regenerate. Without a mask, the entire reference
            guides the result. Add a description in Canvas after applying.
          </p>
        </div>
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-3">
            {tools.map((t) => (
              <button
                key={t}
                className={BUTTON + " aria-pressed:text-ember"}
                aria-pressed={t === tool}
                onClick={() => choose(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {palette.map((c) => (
              <button
                className={
                  BUTTON +
                  " aspect-square border border-edge aria-pressed:ring-2 ring-ember ring-offset-2 ring-offset-raised"
                }
                key={c}
                aria-label={"Colour " + c}
                aria-pressed={c === color}
                style={{ backgroundColor: c }}
                onClick={() => {
                  tint(c);
                  if (masking || tool === "Erase") choose("Brush");
                }}
              />
            ))}
          </div>
          <label className="block">
            Brush width
            <select
              className={LABELED_FIELD}
              value={size}
              onChange={(e) => resize(Number(e.target.value))}
            >
              {[3, 8, 16, 24, 48, 80, 128].map((n) => (
                <option key={n} value={n}>
                  {n} px
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            Redraw strength
            <select
              className={LABELED_FIELD}
              value={strength}
              onChange={(e) => change(Number(e.target.value))}
            >
              {[0.3, 0.45, 0.55, 0.65, 0.75, 0.9].map((n) => (
                <option key={n} value={n}>
                  {Math.round(n * 100)}%{" "}
                  {n === 0.3
                    ? "· close to original"
                    : n === 0.9
                      ? "· loose"
                      : ""}
                </option>
              ))}
            </select>
          </label>
          <input
            ref={upload}
            hidden
            type="file"
            accept="image/png,image/jpeg"
            aria-label="Reference file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                if (f.size > 20000000) fail("Choose a file under 20 MB.");
                else void importImage(URL.createObjectURL(f));
              }
              e.target.value = "";
            }}
          />
          <div className="flex flex-wrap gap-3">
            <button className={BUTTON} onClick={() => upload.current?.click()}>
              Import image
            </button>
            {a.result && (
              <>
                <button
                  className={BUTTON}
                  onClick={() => void importImage(uri(a.result!.png))}
                >
                  Use result
                </button>
                <button
                  className={BUTTON}
                  onClick={() => void importImage(uri(a.result!.png), true)}
                >
                  Extend edges
                </button>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <button className={ACTION + " w-full"} onClick={apply}>
            Use reference
          </button>
        </fieldset>
      </div>
    </Sheet>
  );
}
