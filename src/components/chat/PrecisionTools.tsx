import { useState } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { connectedColor, exactArea } from "../../lib/utils/pixelSelection";
import { surface } from "../canvas/Drawing";

export default function PrecisionTools({
  image,
  select,
  apply,
}: {
  image: HTMLCanvasElement;
  select: (mask: HTMLCanvasElement) => void;
  apply: (image: HTMLCanvasElement) => void;
}) {
  const { width, height } = image;
  const [values, set] = useState(["0", "0", String(width), String(height)]);
  const [tolerance, change] = useState(12);
  const box = exactArea(values, width, height);
  const button = BUTTON + " min-h-control text-ember";
  function shape(ellipse: boolean) {
    if (!box) return;
    const mask = surface(width, height),
      ctx = mask.getContext("2d")!;
    const { left, top, w, h } = box;
    ctx.fillStyle = "white";
    if (ellipse) {
      ctx.beginPath();
      ctx.ellipse(left + w / 2, top + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI);
      ctx.fill();
    } else ctx.fillRect(left, top, w, h);
    select(mask);
  }
  function sample() {
    if (!box) return;
    const { left, top, w, h } = box;
    const area = image.getContext("2d")!.getImageData(left, top, w, h);
    connectedColor(area.data, w, h, tolerance);
    const mask = surface(width, height);
    mask.getContext("2d")!.putImageData(area, left, top);
    select(mask);
  }
  function crop() {
    if (!box) return;
    const next = surface(box.w, box.h);
    next.getContext("2d")!.drawImage(image, -box.left, -box.top);
    apply(next);
  }
  return (
    <details>
      <summary className="cursor-pointer text-ember">Precise selection</summary>
      <section aria-label="Pixel coordinates" className="mt-2">
        <p className="text-muted">
          Use whole pixels from the top left. The current image is {width} ×{" "}
          {height}.
        </p>
        <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 mt-2">
          {["Left", "Top", "Width", "Height"].map((label, i) => (
            <label key={label} className="block min-w-0">
              {label} (px)
              <input
                className={LABELED_FIELD}
                type="number"
                step={1}
                min={i < 2 ? 0 : 1}
                max={(i % 2 ? height : width) - (i < 2 ? 1 : 0)}
                value={values[i]}
                onChange={(event) =>
                  set(values.map((v, j) => (i === j ? event.target.value : v)))
                }
              />
            </label>
          ))}
        </div>
        {!box && <p role="alert">Keep the entire area inside the image.</p>}
        <div className="flex flex-wrap gap-x-3">
          <button
            type="button"
            className={button}
            disabled={!box}
            onClick={() => shape(false)}
          >
            Select rectangle
          </button>
          <button
            type="button"
            className={button}
            disabled={!box}
            onClick={() => shape(true)}
          >
            Select ellipse
          </button>
          <button
            type="button"
            className={button}
            disabled={!box || box.w < 4 || box.h < 4}
            onClick={crop}
          >
            Crop to coordinates
          </button>
        </div>
        <p className="text-muted">
          Sample the top-left pixel of this box. Select touching colors within
          the box and chosen tolerance.
        </p>
        <div className="flex flex-wrap gap-x-3 items-center">
          {[0, 12, 32].map((n) => (
            <button
              type="button"
              className={BUTTON + " min-h-control aria-pressed:text-ember"}
              aria-pressed={tolerance === n}
              key={n}
              onClick={() => change(n)}
            >
              Tolerance {n}
            </button>
          ))}
          <button
            type="button"
            className={button}
            disabled={!box || box.w * box.h > 2048 * 2048}
            onClick={sample}
          >
            Select connected color
          </button>
        </div>
      </section>
    </details>
  );
}
