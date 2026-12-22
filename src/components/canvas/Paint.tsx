import { invoke } from "@tauri-apps/api/core";
import { terrain } from "./terrain";
import BattleMap from "./BattleMap";
import Restore from "../shared/Restore";
import { Choice, N, Guide, adjust, surface, flood } from "./Drawing";
import { useRecord } from "../../lib/queries/work";
import { exportFile } from "../../lib/utils/export";
import { ROW } from "../../lib/constants/styles";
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
const tools = [
  "Brush",
  "Gradient",
  "Smudge",
  "Blur brush",
  "Wand mask",
  "Lasso mask",
  "Line",
  "Rectangle",
  "Erase",
  "Mask",
  "Unmask",
  "Ellipse",
  "Polygon",
  "Arrow",
  "Fill",
  "Pick colour",
  "Text",
  "Move",
  "Select",
  "Pan",
  "Depth",
];
type Layer = {
  filters?: string[];
  group?: string;
  label?: string;
  ink?: string;
  fontSize?: number;
  position?: number;
  tone?: string;

  blend?: GlobalCompositeOperation;
  name: string;
  opacity: number;
  visible: boolean;
  canvas: HTMLCanvasElement;
};
type SavedLayer = Omit<Layer, "canvas"> & { canvas: string };
type Draft = {
  base: string;
  regions?: { mask: string; prompt: string }[];
  mask: string;
  strength: number;
  layers?: SavedLayer[];
  active?: number;
};
const make = (name: string, canvas: HTMLCanvasElement): Layer => ({
  name,
  canvas,
  opacity: 100,
  visible: true,
});
type Point = [number, number];
type Step = {
  structure?: { layers: Layer[]; active: number };
  layer: HTMLCanvasElement;
  pixels: ImageData;
};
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
  const [isolating, isolate] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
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
  const layers = useRef<Layer[]>([]);
  const [active, pick] = useState(0),
    [revision, redraw] = useState(0),
    [zoom, scale] = useState(100),
    [full, maximise] = useState(false),
    [guide, show] = useState("Off"),
    [vx, moveX] = useState(50),
    [vy, moveY] = useState(50),
    [opacity, alpha] = useState(100),
    [hard, hardness] = useState(100),
    [smooth, smoothing] = useState(0),
    [sym, mirror] = useState("Off"),
    [caption, label] = useState(""),
    [direction, extendTo] = useState("All edges");
  const [brightness, light] = useState(0),
    [contrast, dark] = useState(100),
    [sat, saturate] = useState(100),
    [warm, temperature] = useState(0),
    [sharp, sharpen] = useState(0),
    [blur, soften] = useState(0);
  const [selection, select] = useState<number[]>(),
    [ratio, resizeLayer] = useState(100),
    [degrees, rotate] = useState(0);
  const pan = useRef<[number, number, number, number] | null>(null),
    viewport = useRef<HTMLDivElement>(null);
  const [name, rename] = useState(""),
    albums = useRecord<Record<string, Draft>>(a.scope, "sketchbook", {});
  const current = () => layers.current[active]?.canvas ?? base.current!;
  function renderLayer(l: Layer) {
    if (!l.filters?.length && !l.label && (!l.tone || l.tone === "Original"))
      return l.canvas;
    const out = surface(w, h),
      ctx = out.getContext("2d")!;
    ctx.drawImage(l.canvas, 0, 0);
    if (l.tone && l.tone !== "Original") {
      const image = ctx.getImageData(0, 0, w, h);
      ctx.putImageData(
        adjust(
          image,
          0,
          l.tone === "Vivid" ? 115 : 100,
          l.tone === "Mono" ? 0 : l.tone === "Vivid" ? 140 : 100,
          l.tone === "Warm" ? 24 : l.tone === "Cool" ? -24 : 0,
          0,
        ),
        0,
        0,
      );
    }
    for (const filter of l.filters ?? []) {
      const pixels = ctx.getImageData(0, 0, w, h);
      ctx.putImageData(
        adjust(
          pixels,
          filter === "Lighten" ? 20 : filter === "Darken" ? -20 : 0,
          filter === "Contrast" ? 120 : 100,
          filter === "Desaturate" ? 55 : 100,
          filter === "Warm" ? 15 : 0,
          filter === "Sharpen" ? 25 : 0,
        ),
        0,
        0,
      );
    }
    if (l.label) {
      ctx.font = (l.fontSize ?? 24) + "px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = l.ink ?? "#ffffff";
      ctx.fillText(l.label, w / 2, (h * (l.position ?? 50)) / 100, w * 0.95);
    }
    return out;
  }
  function property(fields: Partial<Layer>, group = false) {
    const l = layers.current[active];
    if (!l) return;
    const step = structure();
    history((p) => [...p.slice(-23), step]);
    redo([]);
    for (const item of layers.current)
      if (item === l || (group && l.group && item.group === l.group))
        Object.assign(item, fields);
    changed();
  }
  function compose() {
    const target = base.current;
    if (!target || !layers.current.length) return;
    const ctx = target.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    for (const l of layers.current)
      if (l.visible) {
        ctx.globalCompositeOperation = l.blend ?? "source-over";
        ctx.globalAlpha = l.opacity / 100;
        ctx.drawImage(renderLayer(l), 0, 0);
      }
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }
  function changed() {
    compose();
    redraw((v) => v + 1);
    autosave();
  }
  function editLayer(op: string) {
    const list = layers.current,
      l = list[active];
    if (!l) return;
    const before = structure();
    history((p) => [...p.slice(-23), before]);
    redo([]);
    let index = active;
    if (op === "Add" || op === "Duplicate") {
      const canvas = surface(w, h);
      if (op === "Duplicate")
        canvas.getContext("2d")!.drawImage(l.canvas, 0, 0);
      list.splice(
        ++index,
        0,
        op === "Duplicate"
          ? { ...l, canvas, name: l.name + " copy" }
          : make("Layer " + (list.length + 1), canvas),
      );
    } else if (op === "Remove" && list.length > 1) {
      list.splice(active, 1);
      index = Math.max(0, active - 1);
    } else if (op === "Merge down" && active > 0) {
      const dest = list[active - 1],
        out = surface(w, h),
        ctx = out.getContext("2d")!;
      for (const part of [dest, l])
        if (part.visible) {
          ctx.globalCompositeOperation = part.blend ?? "source-over";
          ctx.globalAlpha = part.opacity / 100;
          ctx.drawImage(renderLayer(part), 0, 0);
        }
      list.splice(active - 1, 2, make(dest.name, out));
      index--;
    } else if (op === "Hide" || op === "Show") l.visible = !l.visible;
    else if (op === "Up" || op === "Down") {
      index += op === "Up" ? 1 : -1;
      list.splice(active, 1);
      list.splice(index, 0, l);
    }
    pick(index);
    redo([]);
    select(undefined);
    changed();
  }
  function transform(op: string) {
    const can = current(),
      ctx = can.getContext("2d")!,
      copy = surface(w, h);
    copy.getContext("2d")!.drawImage(can, 0, 0);
    const [x, y, b, d] = selection ?? [0, 0, w, h];
    if (!b || !d) return;
    save(can);
    ctx.save();
    if (op === "Adjust") {
      ctx.putImageData(
        adjust(
          ctx.getImageData(x, y, b, d),
          brightness,
          contrast,
          sat,
          warm,
          sharp,
        ),
        x,
        y,
      );
      if (blur) {
        const snap = surface(w, h);
        snap.getContext("2d")!.drawImage(can, 0, 0);
        ctx.clearRect(x, y, b, d);
        ctx.filter = "blur(" + blur + "px)";
        ctx.drawImage(snap, x, y, b, d, x, y, b, d);
      }
    } else if (op === "Crop to frame") {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(copy, x, y, b, d, 0, 0, w, h);
    } else {
      ctx.clearRect(x, y, b, d);
      ctx.translate(x + b / 2, y + d / 2);
      ctx.rotate((degrees * Math.PI) / 180);
      ctx.scale(
        ((op === "Flip horizontal" ? -1 : 1) * ratio) / 100,
        ((op === "Flip vertical" ? -1 : 1) * ratio) / 100,
      );
      ctx.drawImage(copy, x, y, b, d, -b / 2, -d / 2, b, d);
    }
    ctx.restore();
    select(undefined);
    changed();
  }
  const pixels = useRef(new WeakMap<HTMLCanvasElement, string>());
  function encode(c: HTMLCanvasElement) {
    let s = pixels.current.get(c);
    if (!s) {
      s = c.toDataURL();
      pixels.current.set(c, s);
    }
    return s;
  }
  function draft(): Draft {
    return {
      active,
      base: "",
      regions,
      mask: mask.current!.toDataURL(),
      strength,
      layers: layers.current.map((l) => ({
        ...l,
        canvas: encode(l.canvas),
      })),
    };
  }
  async function restoreDraft(d: Draft) {
    const list = await Promise.all(
      (d.layers?.length
        ? d.layers
        : [{ name: "Paper", visible: true, opacity: 100, canvas: d.base }]
      ).map(async (l) => {
        const c = surface(w, h);
        c.getContext("2d")!.drawImage(await picture(l.canvas), 0, 0, w, h);
        return { ...l, canvas: c };
      }),
    );
    const overlay = await picture(d.mask);
    if (!mask.current) return;
    layers.current = list;
    pick(Math.min(list.length - 1, d.active ?? 0));
    change(d.strength);
    regionsSet(d.regions ?? []);
    fill(mask.current, "transparent");
    mask.current.getContext("2d")!.drawImage(overlay, 0, 0, w, h);
    compose();
    history([]);
    redo([]);
    redraw((n) => n + 1);
  }
  async function exportArt(format: string) {
    const target = surface(w, h),
      ctx = target.getContext("2d")!;
    if (format === "jpeg") {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(base.current!, 0, 0);
    target.toBlob(
      (b) => {
        if (b && b.type === "image/" + format)
          void exportFile(format, b).catch((e) => fail(String(e)));
        else fail("Unsupported format on this device.");
      },
      "image/" + format,
      0.95,
    );
  }
  void revision;
  function structure(): Step {
    return {
      ...snapshot(current()),
      structure: { layers: layers.current.map((l) => ({ ...l })), active },
    };
  }
  function save(layer: HTMLCanvasElement) {
    pixels.current.delete(layer);
    const step = snapshot(layer);
    history((p) => [...p.slice(-23), step]);
    redo([]);
    return step;
  }
  const draftKey = "paint:" + w + "x" + h;
  function autosave() {
    if (!base.current || !mask.current) return;
    compose();
    pixels.current.delete(current());
    void writeWork(a.scope, draftKey, draft()).catch((e) => fail(String(e)));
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
    (previous ? redo : history)((p) => [
      ...p,
      item.structure ? structure() : snapshot(item.layer),
    ]);
    (previous ? history : redo)((p) => p.slice(0, -1));
    pixels.current.delete(item.layer);
    if (item.structure) {
      layers.current = item.structure.layers;
      pick(item.structure.active);
      select(undefined);
      redraw((n) => n + 1);
    } else item.layer.getContext("2d")!.putImageData(item.pixels, 0, 0);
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
      const draft = await readWork<Draft>(a.scope, draftKey);
      if (!alive) return;
      if (
        draft &&
        (!a.reference ||
          window.confirm(
            "Restore the layered autosave? Cancel opens the selected reference instead.",
          ))
      ) {
        await restoreDraft(draft);
        if (alive) wait(false);
        return;
      }
      layers.current = [make("Paper", surface(w, h))];
      const saved = a.reference;
      const img = saved && (await picture(uri(saved.reference)));
      const stencil = saved?.mask && (await picture(uri(saved.mask)));
      if (!alive) return;
      fill(current(), palette[0]);
      if (img) current().getContext("2d")!.drawImage(img, 0, 0, w, h);
      compose();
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
      save(current());
      save(mask.current);
      fill(current(), "transparent");
      fill(mask.current, extend ? "#ff3c14" : "transparent");
      const ratio =
        Math.min(w / img.width, h / img.height) * (extend ? 0.72 : 1);
      const width = img.width * ratio,
        height = img.height * ratio,
        x =
          extend && direction === "Left"
            ? w - width
            : extend && direction === "Right"
              ? 0
              : (w - width) / 2,
        y =
          extend && direction === "Top"
            ? h - height
            : extend && direction === "Bottom"
              ? 0
              : (h - height) / 2;
      current().getContext("2d")!.drawImage(img, x, y, width, height);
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
  const [regions, regionsSet] = useState(a.reference?.regions ?? []),
    [region, regionSet] = useState("");
  const points = useRef<Point[]>([]);
  function pushLayer(canvas: HTMLCanvasElement, name: string) {
    if (layers.current.length >= 16) {
      fail("Merge layers before adding another.");
      return;
    }
    const step = structure();
    history((p) => [...p.slice(-23), step]);
    redo([]);
    layers.current.push(make(name, canvas));
    pick(layers.current.length - 1);
    changed();
  }
  const masking = ["Mask", "Unmask", "Wand mask", "Lasso mask"].includes(tool);
  function paint(e: PointerEvent<HTMLCanvasElement>) {
    if (pan.current && viewport.current) {
      const [x, y, left, top] = pan.current;
      viewport.current.scrollTo(left + x - e.clientX, top + y - e.clientY);
      return;
    }
    const stroke = drag.current;
    if (!stroke || stroke.id !== e.pointerId) return;
    const { start, last, before } = stroke;
    let [x, y] = position(e);
    const c = before.layer.getContext("2d")!,
      dx = x - start[0],
      dy = y - start[1];
    if (tool === "Select") {
      select(
        [
          Math.min(start[0], x),
          Math.min(start[1], y),
          Math.abs(dx),
          Math.abs(dy),
        ].map(Math.round),
      );
      return;
    }
    if (tool === "Wand mask") {
      const data = base
          .current!.getContext("2d")!
          .getImageData(0, 0, w, h).data,
        at = (Math.floor(y) * w + Math.floor(x)) * 4,
        out = c.getImageData(0, 0, w, h);
      for (let i = 0; i < data.length; i += 4)
        if (
          Math.abs(data[i] - data[at]) +
            Math.abs(data[i + 1] - data[at + 1]) +
            Math.abs(data[i + 2] - data[at + 2]) <
          75
        )
          out.data.set([255, 60, 20, 255], i);
      c.putImageData(out, 0, 0);
      drag.current = null;
      autosave();
      return;
    }
    if (tool === "Lasso mask") {
      points.current.push([x, y]);
      c.putImageData(before.pixels, 0, 0);
      c.beginPath();
      c.moveTo(...start);
      for (const q of points.current) c.lineTo(...q);
      c.closePath();
      c.fillStyle = "#ff3c14";
      c.fill();
      return;
    }
    if (tool === "Gradient") {
      const g = c.createLinearGradient(...start, x, y);
      g.addColorStop(0, color);
      g.addColorStop(1, "transparent");
      c.putImageData(before.pixels, 0, 0);
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
      compose();
      return;
    }
    if (tool === "Smudge" || tool === "Blur brush") {
      c.save();
      c.beginPath();
      c.arc(x, y, size / 2, 0, Math.PI * 2);
      c.clip();
      c.globalAlpha = 0.5;
      c.filter = "blur(" + (tool === "Smudge" ? 1 : 4) + "px)";
      c.drawImage(
        before.layer,
        tool === "Smudge" ? x - last[0] : 0,
        tool === "Smudge" ? y - last[1] : 0,
      );
      c.restore();
      stroke.last = [x, y];
      compose();
      return;
    }
    if (tool === "Fill") {
      flood(c, x, y, color);
      compose();
      drag.current = null;
      autosave();
      return;
    }
    const free = ["Brush", "Erase", "Mask", "Unmask", "Depth"].includes(tool);
    if (!free) c.putImageData(before.pixels, 0, 0);
    if (free && smooth) {
      x += ((last[0] - x) * smooth) / 100;
      y += ((last[1] - y) * smooth) / 100;
    }
    if (tool === "Move") {
      const [sx, sy, sw, sh] = selection ?? [0, 0, w, h];
      c.clearRect(sx, sy, sw, sh);
      c.putImageData(before.pixels, dx, dy, sx, sy, sw, sh);
      compose();
      return;
    }
    function draw(flip: boolean) {
      c.save();
      if (flip) {
        c.translate(w, 0);
        c.scale(-1, 1);
      }
      c.lineCap = c.lineJoin = "round";
      c.lineWidth =
        size *
        (e.pointerType === "pen" && e.pressure
          ? Math.max(0.15, e.pressure)
          : 1);
      c.globalAlpha = masking ? 1 : opacity / 100;
      if (hard < 100 && free && !masking)
        c.filter = "blur(" + ((100 - hard) * size) / 300 + "px)";
      c.strokeStyle = c.fillStyle = masking
        ? "#ff3c14"
        : tool === "Depth"
          ? "hsl(0 0% " + Math.round((y / h) * 100) + "%)"
          : color;
      if (tool === "Unmask" || tool === "Erase")
        c.globalCompositeOperation = "destination-out";
      c.beginPath();
      if (tool === "Rectangle") c.fillRect(...start, dx, dy);
      else if (tool === "Ellipse") {
        c.ellipse(
          start[0] + dx / 2,
          start[1] + dy / 2,
          Math.abs(dx / 2),
          Math.abs(dy / 2),
          0,
          0,
          Math.PI * 2,
        );
        c.fill();
      } else if (tool === "Polygon") {
        for (let j = 0; j < 6; j++) {
          const t = (j * Math.PI) / 3;
          c.lineTo(
            start[0] + Math.abs(dx) * Math.cos(t),
            start[1] + Math.abs(dy) * Math.sin(t),
          );
        }
        c.closePath();
        c.fill();
      } else if (tool === "Text") {
        c.font = size + "px sans-serif";
        c.fillText(caption, x, y);
      } else {
        c.moveTo(...(free ? last : start));
        c.lineTo(x + 0.001, y);
        if (tool === "Arrow") {
          for (const k of [-0.6, 0.6]) {
            const angle = Math.atan2(dy, dx) + k;
            c.moveTo(x, y);
            c.lineTo(
              x - 3 * size * Math.cos(angle),
              y - 3 * size * Math.sin(angle),
            );
          }
        }
        c.stroke();
      }
      c.restore();
    }
    draw(false);
    if (sym === "Mirror" && !masking) draw(true);
    stroke.last = [x, y];
    compose();
  }
  function stencilData() {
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
    return hasMask ? layer.toDataURL().split(",")[1] : undefined;
  }
  const [intent, interpret] = useState("Custom");
  function exactFloor() {
    const layout = surface(w, h),
      c = layout.getContext("2d")!,
      data = snapshot(base.current!).pixels;
    for (let i = 0; i < data.data.length; i += 4) {
      const a = data.data;
      a[i] =
        a[i + 1] =
        a[i + 2] =
          a[i + 3] && a[i] + a[i + 1] + a[i + 2] > 390 ? 255 : 0;
      a[i + 3] = 255;
    }
    c.putImageData(data, 0, 0);
    pushLayer(terrain(layout, "Basalt cave", 1, 0, true), "Exact cave");
  }
  async function references(files: File[]) {
    if (
      files.length + layers.current.length > 16 ||
      files.some((f) => f.size > 20000000)
    ) {
      fail("Use up to 16 layers and 20 MB per file.");
      return;
    }
    wait(true);
    try {
      for (const file of files) {
        const url = URL.createObjectURL(file);
        try {
          const img = await picture(url),
            c = surface(w, h),
            scale = Math.min(w / img.width, h / img.height);
          c.getContext("2d")!.drawImage(
            img,
            (w - img.width * scale) / 2,
            (h - img.height * scale) / 2,
            img.width * scale,
            img.height * scale,
          );
          pushLayer(c, file.name);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
    } catch {
      fail("Choose readable PNG or JPEG files.");
    } finally {
      wait(false);
    }
  }
  function apply() {
    autosave();
    const flattened = surface(w, h);
    fill(flattened, palette[0]);
    flattened.getContext("2d")!.drawImage(base.current!, 0, 0);
    a.setReference({
      reference: flattened.toDataURL().split(",")[1],
      mask: stencilData(),
      regions,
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
      full={full}
      close={close}
    >
      <div className="grid gap-4 text-sm min-[740px]:grid-cols-[1fr_14rem]">
        <div className="min-w-0">
          <div className="mb-2 flex items-center justify-between gap-2">
            <button className={BUTTON} onClick={() => maximise(!full)}>
              {full ? "Windowed" : "Full screen"}
            </button>
            <button
              className={BUTTON}
              onClick={() => scale(Math.max(50, zoom - 25))}
            >
              −
            </button>
            <button className={BUTTON} onClick={() => scale(100)}>
              {zoom}%
            </button>
            <button
              className={BUTTON}
              onClick={() => scale(Math.min(500, zoom + 25))}
            >
              +
            </button>
          </div>
          <div
            ref={viewport}
            className="overflow-auto bg-canvas"
            style={{ maxHeight: full ? "72dvh" : "53dvh" }}
          >
            <div
              className="relative mx-auto overflow-hidden rounded-lg"
              style={{
                width:
                  "min(" +
                  zoom +
                  "%, " +
                  ((zoom / 100) * (full ? 72 : 53) * w) / h +
                  "dvh)",
              }}
            >
              <canvas
                ref={base}
                width={w}
                height={h}
                className="block w-full"
              />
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
                  if (tool === "Pan") {
                    pan.current = [
                      e.clientX,
                      e.clientY,
                      viewport.current!.scrollLeft,
                      viewport.current!.scrollTop,
                    ];
                    return;
                  }
                  if (tool === "Pick colour") {
                    const pixel = base
                      .current!.getContext("2d")!
                      .getImageData(...start, 1, 1).data;
                    tint(
                      "#" +
                        Array.from(pixel.slice(0, 3))
                          .map((v) => v.toString(16).padStart(2, "0"))
                          .join(""),
                    );
                    choose("Brush");
                    return;
                  }
                  if (!masking && !layers.current[active]?.visible) {
                    fail("Show this layer before painting.");
                    return;
                  }
                  fail("");
                  points.current = [];
                  drag.current = {
                    start,
                    last: start,
                    id: e.pointerId,
                    before: save(masking ? mask.current! : current()),
                  };
                  paint(e);
                }}
                onPointerMove={paint}
                onPointerUp={(e) => {
                  if (e.pointerId === drag.current?.id) {
                    paint(e);
                    drag.current = null;
                    if (tool === "Move") select(undefined);
                    autosave();
                  }
                }}
                onLostPointerCapture={() => {
                  if (drag.current) autosave();
                  drag.current = null;
                  pan.current = null;
                }}
              />
              <Guide mode={guide} x={vx} y={vy} />
              {selection && (
                <div
                  className="pointer-events-none absolute border border-dashed border-blue-500"
                  style={{
                    left: (selection[0] / w) * 100 + "%",
                    top: (selection[1] / h) * 100 + "%",
                    width: (selection[2] / w) * 100 + "%",
                    height: (selection[3] / h) * 100 + "%",
                  }}
                />
              )}
            </div>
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
                const l = masking ? mask.current! : current();
                save(l);
                fill(l, "transparent");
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
          <BattleMap
            scope={a.scope}
            source={() => base.current!}
            add={pushLayer}
            paint={() => {
              tint("#ffffff");
              resize(48);
              choose("Brush");
            }}
            describe={(s) => {
              a.setDescription(s);
              a.setQuick(false);
              change(0.55);
            }}
          />
          <details className="space-y-3">
            <summary className="cursor-pointer text-ember">
              Regional prompts · {regions.length}
            </summary>
            <p>
              Paint a mask for each prompt. Each region adds one generation in
              order after the main image. History keeps each pass.
            </p>
            <label className="block">
              Region description
              <input
                className={LABELED_FIELD}
                value={region}
                maxLength={300}
                onChange={(e) => regionSet(e.target.value)}
              />
            </label>
            <button
              className={BUTTON}
              disabled={!region.trim() || regions.length >= 5}
              onClick={() => {
                const data = stencilData();
                if (!data) {
                  fail("Paint a mask first.");
                  return;
                }
                regionsSet([...regions, { prompt: region, mask: data }]);
                regionSet("");
                fill(mask.current!, "transparent");
                autosave();
                fail("");
              }}
            >
              Add masked region
            </button>
            {regions.map((r, i) => (
              <button
                key={i}
                className={ROW}
                onClick={() => regionsSet(regions.filter((_, j) => i !== j))}
              >
                Remove {i + 1} · {r.prompt}
              </button>
            ))}
          </details>
          <Choice
            label="Brush preset"
            value="Custom"
            options={[
              "Custom",
              "Pencil",
              "Ink",
              "Charcoal",
              "Airbrush",
              "Soft paint",
            ]}
            onChange={(v) => {
              const i = [
                "Pencil",
                "Ink",
                "Charcoal",
                "Airbrush",
                "Soft paint",
              ].indexOf(v);
              if (i < 0) return;
              choose("Brush");
              resize([3, 8, 16, 48, 24][i]);
              alpha([75, 100, 50, 25, 75][i]);
              hardness([100, 100, 75, 25, 50][i]);
              smoothing(i === 1 ? 40 : 0);
            }}
          />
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
          <Choice
            label="Reference interpretation"
            options={[
              "Custom",
              "Layout",
              "Sketch",
              "Colour",
              "Composition",
              "Style",
              "Exact cave floor",
            ]}
            value={intent}
            onChange={(v) => {
              interpret(v);
              change(
                (
                  {
                    Layout: 0.3,
                    Sketch: 0.75,
                    Colour: 0.9,
                    Composition: 0.45,
                    Style: 0.65,
                  } as Record<string, number>
                )[v] ?? 0.55,
              );
            }}
          />
          {intent === "Exact cave floor" ? (
            <>
              <p>
                Paint light paths on black rock. Export the rendered layer as
                PNG to keep geometry exact. Generating again can move walls.
              </p>
              <button className={ROW} onClick={exactFloor}>
                Render exact cave layer
              </button>
            </>
          ) : (
            <p className="text-muted">
              These presets control redraw strength. All visible layers are
              composited before generation.
            </p>
          )}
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
          {tool === "Text" && (
            <label className="block">
              Text overlay
              <input
                className={LABELED_FIELD}
                value={caption}
                onChange={(e) => label(e.target.value)}
              />
            </label>
          )}
          <details className="space-y-3">
            <summary className="cursor-pointer text-ember">
              Brush and guides
            </summary>
            <label className="block">
              Custom colour
              <input
                type="color"
                className={LABELED_FIELD}
                value={color}
                onChange={(e) => tint(e.target.value)}
              />
            </label>
            <N
              label="Brush opacity %"
              value={opacity}
              onChange={alpha}
              options={[10, 25, 50, 75, 100]}
            />
            <N
              label="Hardness %"
              value={hard}
              onChange={hardness}
              options={[0, 25, 50, 75, 100]}
            />
            <N
              label="Smoothing %"
              value={smooth}
              onChange={smoothing}
              options={[0, 20, 40, 60, 80]}
            />
            <Choice
              label="Symmetry"
              value={sym}
              options={["Off", "Mirror"]}
              onChange={mirror}
            />
            <Choice
              label="Guide"
              value={guide}
              options={[
                "Off",
                "One point",
                "Two points",
                "Thirds",
                "Grid",
                "Floor plan",
              ]}
              onChange={show}
            />
            <N
              label="Vanishing point %"
              value={vx}
              options={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]}
              onChange={moveX}
            />
            <N
              label="Horizon %"
              value={vy}
              options={[10, 20, 30, 40, 50, 60, 70, 80, 90]}
              onChange={moveY}
            />
            <p className="text-muted">
              Guides stay out of exports. Depth paints near areas light and
              distant areas dark.
            </p>
          </details>
          <details className="space-y-3">
            <summary className="cursor-pointer text-ember">
              Layers and selection
            </summary>
            {layers.current.map((l, i) => (
              <button
                key={i}
                className={ROW + " aria-pressed:bg-hover"}
                aria-pressed={i === active}
                onClick={() => pick(i)}
              >
                {i + 1} · {l.name}
                {l.visible ? "" : " (hidden)"}
              </button>
            ))}
            <div className="flex flex-wrap gap-3">
              {[
                "Add",
                "Duplicate",
                "Up",
                "Down",
                "Merge down",
                layers.current[active]?.visible ? "Hide" : "Show",
                "Remove",
              ].map((op) => (
                <button
                  key={op}
                  className={BUTTON}
                  disabled={
                    (op === "Up" && active === layers.current.length - 1) ||
                    (["Down", "Merge down"].includes(op) && active === 0) ||
                    (op === "Remove" && layers.current.length === 1) ||
                    (["Add", "Duplicate"].includes(op) &&
                      layers.current.length >= 16)
                  }
                  onClick={() => editLayer(op)}
                >
                  {op}
                </button>
              ))}
            </div>
            {(["label", "group"] as const).map((key) => (
              <label key={key} className="block">
                {key === "label" ? "Editable caption" : "Layer group"}
                <input
                  className={LABELED_FIELD}
                  key={JSON.stringify([active, layers.current[active]?.[key]])}
                  defaultValue={layers.current[active]?.[key] ?? ""}
                  maxLength={100}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim();
                    if (v !== (layers.current[active]?.[key] ?? ""))
                      property(
                        key === "label"
                          ? { label: v, ink: color, fontSize: size }
                          : { group: v },
                      );
                  }}
                />
              </label>
            ))}
            {layers.current[active]?.label && (
              <>
                <N
                  label="Caption height %"
                  value={layers.current[active].position ?? 50}
                  options={[10, 25, 50, 75, 90]}
                  onChange={(position) => property({ position })}
                />
                <button
                  className={ROW}
                  onClick={() => property({ ink: color, fontSize: size })}
                >
                  Use brush colour and size
                </button>
              </>
            )}
            {layers.current[active]?.group && (
              <button
                className={ROW}
                onClick={() =>
                  property({ visible: !layers.current[active].visible }, true)
                }
              >
                {layers.current[active].visible ? "Hide group" : "Show group"}
              </button>
            )}
            <Choice
              label="Layer colour"
              value={layers.current[active]?.tone ?? "Original"}
              options={["Original", "Warm", "Cool", "Mono", "Vivid"]}
              onChange={(tone) => property({ tone })}
            />
            {navigator.userAgent.includes("Mac") && (
              <button
                className={ROW}
                disabled={isolating}
                onClick={async () => {
                  const layer = current();
                  isolate(true);
                  fail("");
                  try {
                    const png = await invoke<string>("cutout", {
                      image: layer.toDataURL().split(",")[1],
                    });
                    const image = await picture(uri(png));
                    if (!mounted.current) return;
                    const cut = surface(w, h);
                    cut.getContext("2d")!.drawImage(image, 0, 0, w, h);
                    pushLayer(cut, "Isolated subject");
                  } catch (e) {
                    fail(String(e));
                  } finally {
                    isolate(false);
                  }
                }}
              >
                {isolating
                  ? "Finding foreground…"
                  : "Isolate subject on new layer · macOS 14+"}
              </button>
            )}
            <button
              className={ROW}
              onClick={() => {
                const layer = current();
                save(layer);
                const c = layer.getContext("2d")!;
                for (const x of [0, w - 1])
                  for (const y of [0, h - 1]) flood(c, x, y, "transparent");
                changed();
              }}
            >
              Clear solid backgrounds from corners
            </button>
            <details>
              <summary>Adjustment stack and masks</summary>
              <p>
                {layers.current[active]?.filters?.join(" → ") ||
                  "Original pixels"}
              </p>
              {[
                "Lighten",
                "Darken",
                "Warm",
                "Contrast",
                "Desaturate",
                "Sharpen",
              ].map((f) => (
                <button
                  key={f}
                  className={ROW}
                  disabled={(layers.current[active]?.filters?.length ?? 0) >= 8}
                  onClick={() =>
                    property({
                      filters: [...(layers.current[active].filters ?? []), f],
                    })
                  }
                >
                  {f}
                </button>
              ))}
              <button
                className={ROW}
                onClick={() =>
                  property({
                    filters: layers.current[active]?.filters?.slice(0, -1),
                  })
                }
              >
                Remove last adjustment
              </button>
              {["Keep", "Cut"].map((op) => (
                <button
                  key={op}
                  className={ROW}
                  onClick={() => {
                    if (!stencilData()) {
                      fail("Paint a mask first.");
                      return;
                    }
                    const src = layers.current[active],
                      dest = surface(w, h),
                      c = dest.getContext("2d")!;
                    c.drawImage(renderLayer(src), 0, 0);
                    c.globalCompositeOperation =
                      op === "Keep" ? "destination-in" : "destination-out";
                    c.drawImage(mask.current!, 0, 0);
                    if (layers.current.length >= 16) {
                      fail("Merge layers before adding another.");
                      return;
                    }
                    pushLayer(dest, op + " masked area");
                    src.visible = false;
                    changed();
                  }}
                >
                  {op} masked pixels on new layer
                </button>
              ))}
            </details>
            <Choice
              label="Layer blend"
              value={layers.current[active]?.blend ?? "source-over"}
              options={[
                "source-over",
                "multiply",
                "screen",
                "overlay",
                "darken",
                "lighten",
                "soft-light",
                "difference",
              ]}
              onChange={(v) => {
                const step = structure();
                history((p) => [...p.slice(-23), step]);
                redo([]);
                layers.current[active].blend = v as GlobalCompositeOperation;
                changed();
              }}
            />
            <N
              label="Layer opacity %"
              value={layers.current[active]?.opacity ?? 100}
              options={[10, 25, 50, 75, 100]}
              onChange={(v) => {
                property({ opacity: v });
              }}
            />
            <N
              label="Resize %"
              value={ratio}
              options={[25, 50, 75, 100, 125, 150, 200]}
              onChange={resizeLayer}
            />
            <N
              label="Rotation °"
              value={degrees}
              options={[-90, -45, 0, 15, 30, 45, 90, 180]}
              onChange={rotate}
            />
            <div className="flex flex-wrap gap-3">
              {[
                "Transform",
                "Crop to frame",
                "Flip horizontal",
                "Flip vertical",
              ].map((op) => (
                <button
                  className={BUTTON}
                  key={op}
                  onClick={() => transform(op)}
                >
                  {op}
                </button>
              ))}
              <button className={BUTTON} onClick={() => select(undefined)}>
                Deselect
              </button>
            </div>
            <p className="text-muted">
              Select a region first or transform the entire active layer. Undo
              includes layer changes.
            </p>
          </details>
          <details className="space-y-3">
            <summary className="cursor-pointer text-ember">
              Image adjustments
            </summary>
            <N
              label="Brightness"
              value={brightness}
              options={[-60, -30, 0, 30, 60]}
              onChange={light}
            />
            <N
              label="Contrast"
              value={contrast}
              options={[50, 75, 100, 125, 150, 200]}
              onChange={dark}
            />
            <N
              label="Saturation"
              value={sat}
              options={[0, 50, 75, 100, 125, 150, 200]}
              onChange={saturate}
            />
            <N
              label="Temperature"
              value={warm}
              options={[-60, -30, 0, 30, 60]}
              onChange={temperature}
            />
            <N
              label="Sharpen"
              value={sharp}
              options={[0, 10, 25, 50]}
              onChange={sharpen}
            />
            <N
              label="Blur px"
              value={blur}
              options={[0, 1, 3, 6, 12]}
              onChange={soften}
            />
            <button className={BUTTON} onClick={() => transform("Adjust")}>
              Apply adjustments
            </button>
            <Choice
              label="Extend toward"
              value={direction}
              options={["All edges", "Left", "Right", "Top", "Bottom"]}
              onChange={extendTo}
            />
          </details>
          <details className="space-y-3">
            <summary className="cursor-pointer text-ember">
              Sketchbook and export
            </summary>
            <Restore<Draft>
              scope={a.scope}
              kind={draftKey}
              apply={async (v) => {
                await restoreDraft(v);
                await writeWork(a.scope, draftKey, v);
              }}
            />
            <Restore<{ value: Record<string, Draft> }>
              scope={a.scope}
              kind="sketchbook"
              apply={(v) => albums.set(v.value)}
            />
            <label className="block">
              Sketch name
              <input
                className={LABELED_FIELD}
                value={name}
                onChange={(e) => rename(e.target.value)}
                maxLength={70}
              />
            </label>
            <button
              className={BUTTON}
              disabled={!name.trim() || !albums.ready}
              onClick={() => {
                albums.set({ ...albums.value, [name.trim()]: draft() });
                rename("");
              }}
            >
              Save editable copy
            </button>
            {Object.entries(albums.value).map(([k, d]) => (
              <div key={k} className="flex gap-2">
                <button
                  className={ROW + " truncate"}
                  onClick={() =>
                    void restoreDraft(d)
                      .then(autosave)
                      .catch((e) => fail(String(e)))
                  }
                >
                  {k}
                </button>
                <button
                  className={BUTTON}
                  onClick={() => {
                    if (window.confirm("Delete this copy?")) {
                      const list = { ...albums.value };
                      delete list[k];
                      albums.set(list);
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            ))}
            {albums.error && <p role="alert">{albums.error}</p>}
            <div className="flex flex-wrap gap-3">
              {["png", "jpeg", "webp"].map((f) => (
                <button
                  key={f}
                  className={BUTTON}
                  onClick={() => void exportArt(f)}
                >
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </details>{" "}
          <label className="block">
            Add reference layers
            <input
              className={LABELED_FIELD}
              type="file"
              multiple
              accept="image/png,image/jpeg"
              disabled={busy}
              onChange={(e) => {
                void references(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
            />
          </label>
          <button
            className={ROW}
            disabled={busy}
            onClick={() => void importImage(current().toDataURL(), true)}
          >
            Outpaint active layer
          </button>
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
