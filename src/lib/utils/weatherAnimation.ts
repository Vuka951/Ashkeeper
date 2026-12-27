export const weather = ["Snow", "Rain", "Embers"] as const;
export type Weather = (typeof weather)[number];
export const loopMs = 4000;
export const fps = 20;

export function videoSize(width: number, height: number): [number, number] {
  const ratio = Math.min(1, 768 / Math.max(width, height));
  const even = (n: number) => Math.max(2, Math.round((n * ratio) / 2) * 2);
  return [even(width), even(height)];
}

const fract = (n: number) => n - Math.floor(n);
const tau = 2 * Math.PI;
// Build a small, fixed particle field once. Wrap at integer cycles to
// avoid a discontinuity when the animation repeats.
export type Density = "Sparse" | "Normal" | "Dense";
export type Wind = -1 | 0 | 1;
export function particles(effect: Weather, density: Density = "Normal") {
  let seed = 3419;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  const count = effect === "Embers" ? 78 : effect === "Snow" ? 160 : 240;
  const length = Math.round(
    count * (density === "Sparse" ? 0.5 : density === "Dense" ? 1.5 : 1),
  );
  return Array.from({ length }, () => {
    const depth = random();
    return {
      start: random(),
      lane: random(),
      phase: random() * tau,
      depth,
      cycles:
        effect === "Rain"
          ? 3 + Math.floor(depth * 3)
          : effect === "Snow" && depth > 0.83
            ? 2
            : 1,
    };
  });
}
export function particleAt(
  p: ReturnType<typeof particles>[number],
  effect: Weather,
  time: number,
  direction: Wind = -1,
) {
  const progress = fract(p.start + fract(time / loopMs) * p.cycles);
  const angle = p.phase + tau * progress;
  const wind =
    effect === "Rain"
      ? direction * 0.2 * progress
      : Math.sin(angle) * (0.012 + p.depth * 0.033) +
        Math.sin(2 * angle) * 0.008 +
        direction * (effect === "Snow" ? 0.14 : 0.09) * progress;
  const y =
    effect === "Embers" ? 1 - progress * (0.34 + 0.65 * p.depth) : progress;
  const glow = effect === "Embers" ? 0.7 + 0.3 * Math.sin(3 * angle) : 1;
  const alpha =
    (0.25 + 0.7 * p.depth) *
    Math.min(1, progress * 10, (1 - progress) * 5) *
    glow;
  return { x: fract(p.lane + wind), y, alpha };
}

export type WeatherScope =
  "Everywhere" | "Inside selection" | "Outside selection";
export type WeatherOptions = {
  mask?: HTMLCanvasElement;
  scope?: WeatherScope;
  direction?: Wind;
  density?: Density;
};

export function paintWeather(
  canvas: HTMLCanvasElement,
  image: HTMLCanvasElement,
  effect: Weather,
  options: WeatherOptions = {},
) {
  const ctx = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const field = particles(effect, options.density);
  const direction = options.direction ?? -1;
  const scale = Math.max(0.5, Math.min(w, h) / 480);
  return (time: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = effect === "Embers" ? "#ffb451" : "#f4f8ff";
    ctx.strokeStyle = "#c6deff";
    for (const p of field) {
      const { x, y, alpha } = particleAt(p, effect, time, direction);
      const r = scale * (0.6 + 1.65 * p.depth);
      if (effect === "Rain") {
        ctx.globalAlpha = alpha * 0.58;
        ctx.lineWidth = r * 0.62;
        ctx.beginPath();
        ctx.moveTo(x * w, y * h);
        ctx.lineTo(x * w + (direction * (r * 1.1 * w)) / h, y * h + r * 5.5);
        ctx.stroke();
      } else {
        if (effect === "Embers") {
          ctx.globalAlpha = alpha * 0.15;
          ctx.beginPath();
          ctx.arc(x * w, y * h, r * 3, 0, tau);
          ctx.fill();
        }
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(x * w, y * h, r, 0, tau);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    // Clip only the particles. Keep the source underneath untouched.
    if (options.mask && options.scope && options.scope !== "Everywhere") {
      ctx.globalCompositeOperation =
        options.scope === "Inside selection"
          ? "destination-in"
          : "destination-out";
      ctx.drawImage(options.mask, 0, 0, w, h);
    }
    ctx.globalCompositeOperation = "destination-over";
    ctx.drawImage(image, 0, 0, w, h);
    ctx.fillStyle = "#171822";
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
  };
}
