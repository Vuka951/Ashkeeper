import { LABELED_FIELD } from "../../lib/constants/styles";
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
}) {
  return (
    <label className="block">
      {label}
      <select
        className={LABELED_FIELD}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
}
export function N({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  options: number[];
}) {
  return (
    <Choice
      label={label}
      value={String(value)}
      onChange={(v) => onChange(+v)}
      options={options.map(String)}
    />
  );
}
export function surface(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
export function flood(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
) {
  const { width: w, height: h } = ctx.canvas;
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const image = ctx.getImageData(0, 0, w, h),
    pixels = new Uint32Array(image.data.buffer);
  const start = Math.floor(y) * w + Math.floor(x),
    original = pixels[start];
  const target = surface(1, 1).getContext("2d")!;
  target.fillStyle = color;
  target.fillRect(0, 0, 1, 1);
  const next = new Uint32Array(target.getImageData(0, 0, 1, 1).data.buffer)[0];
  if (next === original) return;
  const stack = new Int32Array(w * h);
  let n = 0;
  function add(i: number) {
    if (pixels[i] === original) {
      pixels[i] = next;
      stack[n++] = i;
    }
  }
  add(start);
  while (n) {
    const p = stack[--n];
    if (p % w) add(p - 1);
    if (p % w < w - 1) add(p + 1);
    add(p - w);
    add(p + w);
  }
  ctx.putImageData(image, 0, 0);
}
export function Guide({ mode, x, y }: { mode: string; x: number; y: number }) {
  if (mode === "Off") return null;
  const n = mode === "Thirds" ? 3 : mode === "Floor plan" ? 20 : 10;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 w-full h-full"
      stroke="#009cce"
      strokeWidth=".28"
      opacity=".8"
    >
      {["Thirds", "Grid", "Floor plan"].includes(mode) ? (
        Array.from({ length: n - 1 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${(100 * (i + 1)) / n}h100 M${(100 * (i + 1)) / n} 0v100`}
          />
        ))
      ) : (
        <>
          <path d={`M0 ${y}h100`} />
          {(mode === "Two points" ? [x - 40, x + 40] : [x]).map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={y} r={1.5} fill="#ff9540" />
              {Array.from({ length: 24 }, (_, i) => (
                <path
                  key={i}
                  d={`M${cx} ${y}l${150 * Math.cos((i * Math.PI) / 12)} ${150 * Math.sin((i * Math.PI) / 12)}`}
                />
              ))}
            </g>
          ))}
        </>
      )}
    </svg>
  );
}
export function adjust(
  image: ImageData,
  bright: number,
  contrast: number,
  saturation: number,
  temp: number,
  sharp: number,
) {
  const a = image.data,
    w = image.width;
  const source = sharp ? a.slice() : a;
  for (let i = 0; i < a.length; i += 4) {
    const grey =
      source[i] * 0.299 + source[i + 1] * 0.587 + source[i + 2] * 0.114;
    for (let k = 0; k < 3; k++) {
      const j = i + k;
      let v = source[j];
      if (
        sharp &&
        i >= w * 4 &&
        i < a.length - w * 4 &&
        (i / 4) % w > 0 &&
        (i / 4) % w < w - 1
      )
        v +=
          ((4 * v -
            source[j - 4] -
            source[j + 4] -
            source[j - w * 4] -
            source[j + w * 4]) *
            sharp) /
          100;
      a[j] =
        ((grey + ((v - grey) * saturation) / 100 - 128) * contrast) / 100 +
        128 +
        bright +
        (1 - k) * temp;
    }
  }
  return image;
}
