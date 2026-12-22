import { surface } from "./Drawing";
export const layouts = [
  "T junction",
  "Crossroads",
  "Bend",
  "Straight",
  "Winding path",
  "Chamber",
  "Floor plan",
  "Painted floor",
];
export const themes = [
  "Basalt cave",
  "Stone dungeon",
  "Forest trail",
  "Research facility",
  "Ice cave",
  "Lava cavern",
  "Dwarven mine",
  "Desert ruins",
  "Swamp",
  "Castle interior",
  "Tavern",
  "Spaceship",
  "Pirate ship",
  "Crypt",
  "Village",
  "Sewer",
  "Temple",
  "Snow pass",
  "Underwater cave",
  "Modern office",
  "Neon city",
  "House",
];
export const mapPrompt = (theme: string, layout: string) =>
  "Orthographic overhead tabletop battle map, roof cut away, " +
  theme +
  ", " +
  (layout === "T junction"
    ? "open T junction with connected west, east and south exits"
    : layout) +
  ", detailed floor, deep shadows, pools of warm light, gridless, no labels";
export function plan(
  w: number,
  h: number,
  layout: string,
  width: number,
  x: number,
  y: number,
  source: HTMLCanvasElement,
) {
  const map = surface(w, h),
    c = map.getContext("2d")!;
  c.fillStyle = "black";
  c.fillRect(0, 0, w, h);
  if (layout === "Painted floor") {
    c.drawImage(source, 0, 0);
    return map;
  }
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = "white";
  c.fillStyle = "white";
  c.lineWidth = (Math.min(w, h) * width) / 100;
  const a = (w * x) / 100,
    b = (h * y) / 100;
  c.beginPath();
  c.moveTo(-20, b);
  if (layout === "Winding path")
    c.bezierCurveTo(a, h * -0.2, a, h * 1.2, w + 20, b);
  else if (layout === "Bend") {
    c.lineTo(a, b);
    c.lineTo(a, h + 20);
  } else c.lineTo(w + 20, b);
  if (["T junction", "Crossroads", "Floor plan", "Chamber"].includes(layout)) {
    c.moveTo(a, layout === "Crossroads" ? -20 : b);
    c.lineTo(a, h + 20);
  }
  if (layout === "Chamber")
    c.fillRect(a - w * 0.22, b - h * 0.22, w * 0.44, h * 0.44);
  if (layout === "Floor plan")
    for (const i of [0.22, 0.77]) {
      c.moveTo(i * w, b);
      c.lineTo(i * w, h * 0.22);
      c.fillRect((i - 0.135) * w, h * 0.07, 0.27 * w, 0.25 * h);
    }
  c.stroke();
  return map;
}
function hash(x: number, y: number, seed: number) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ seed;
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function terrain(
  map: HTMLCanvasElement,
  theme: string,
  seed: number,
  grid: number,
  locked = false,
  layers?: import("../../lib/utils/maps").MapRecipe,
) {
  const w = map.width,
    h = map.height,
    s = Math.min(w, h) / 512,
    out = surface(w, h),
    c = out.getContext("2d")!,
    d = map.getContext("2d")!.getImageData(0, 0, w, h),
    p = d.data;
  const green = theme === themes[2] || theme === "Swamp",
    tech = theme === themes[3] || theme === "Spaceship",
    rock = theme === themes[0] || green || /cave|mine/i.test(theme);
  const palette: Record<string, number[]> = {
    "Ice cave": [0.58, 1.08, 1.55],
    "Lava cavern": [1.68, 0.58, 0.34],
    "Dwarven mine": [1.35, 0.93, 0.6],
    "Desert ruins": [1.5, 1.22, 0.82],
    Swamp: [0.68, 0.85, 0.58],
    House: [1.08, 0.89, 0.65],
    Tavern: [1.14, 0.75, 0.49],
    "Castle interior": [0.9, 0.92, 1.09],
    "Pirate ship": [1.25, 0.87, 0.56],
    Crypt: [0.69, 0.8, 0.81],
    Village: [1, 1.08, 0.78],
    Sewer: [0.58, 0.83, 0.68],
    Temple: [1.29, 1.13, 0.85],
    "Snow pass": [1.2, 1.47, 1.8],
    "Underwater cave": [0.48, 1.08, 1.45],
    "Modern office": [1, 1, 1.12],
    "Neon city": [1.24, 0.63, 1.67],
    Spaceship: [0.73, 1, 1.3],
  };
  const tint = palette[theme] ?? [1, 1, 1];
  const floor = new Uint8Array(w * h),
    dist = new Float32Array(w * h).fill(1000);
  const noise = (x: number, y: number, l: number) => {
    const u = x / l,
      v = y / l,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j;
    return (
      (hash(i, j, seed) * (1 - a) + hash(i + 1, j, seed) * a) * (1 - b) +
      (hash(i, j + 1, seed) * (1 - a) + hash(i + 1, j + 1, seed) * a) * b -
      0.5
    );
  };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        X = x / s,
        Y = y / s,
        t =
          rock && !locked
            ? noise(X, Y, 23) * 19 + noise(X, Y, 6) * 8 + noise(X, Y, 2) * 4
            : 0;
      const j =
        4 *
        (Math.max(0, Math.min(h - 1, y + Math.round(t * s))) * w +
          Math.max(0, Math.min(w - 1, x + Math.round(t * s))));
      floor[i] = +(p[j] + p[j + 1] + p[j + 2] > 380 && p[j + 3] > 100);
    }
  function edge(i: number, j: number, r: number) {
    dist[i] = Math.min(dist[i], floor[i] === floor[j] ? dist[j] + r : 0);
  }
  for (const dir of [1, -1])
    for (let n = 0; n < w * h; n++) {
      const i = dir === 1 ? n : w * h - 1 - n,
        x = i % w,
        j = i - w * dir;
      if (x > 0) edge(i, i - 1, 1);
      if (x < w - 1) edge(i, i + 1, 1);
      if (j >= 0 && j < w * h) {
        edge(i, j, 1);
        if (x > 0) edge(i, j - 1, 1.414);
        if (x < w - 1) edge(i, j + 1, 1.414);
      }
    }
  const lamps: number[][] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        X = x / s,
        Y = y / s,
        r = dist[i] / s,
        f = floor[i],
        rim = !f && r < 19;
      const a = noise(X, Y, 5),
        b = noise(X, Y, 19),
        grain = hash(x, y, seed),
        cloud = noise(X, Y, 60);
      let value = a * 25 + b * 38 + cloud * 42 + (grain - 0.5) * 33;
      if (rock) {
        const size = f ? 9 : green ? 20 : 28,
          u = (X + 4 * a) / size,
          v = (Y + 5 * noise(Y, X, 6)) / size;
        let first = 100,
          second = 100,
          shade = 0;
        for (let k = -1; k <= 1; k++)
          for (let l = -1; l <= 1; l++) {
            const m = Math.floor(u) + k,
              n = Math.floor(v) + l;
            const dx = m + 0.15 + 0.7 * hash(m, n, seed + 7) - u,
              dy = n + 0.15 + 0.7 * hash(n, m, seed + 3) - v,
              q = dx * dx + dy * dy;
            if (q < first) {
              second = first;
              first = q;
              shade = hash(m, n, seed + 5) - 0.5 + dy * 0.55 + dx * 0.32;
            } else if (q < second) second = q;
          }
        const diff = (second - first) * size;
        value +=
          (shade * 84 + (diff < 1 ? -60 : diff < 2 ? 24 : 0)) * (f ? 0.23 : 1);
      } else if (f && (theme === "House" || theme === "Tavern")) {
        const row = Math.floor(Y / 11),
          u = X + hash(row, 0, seed) * 94;
        const seam = u % 94 < 1 || Y % 11 < 1;
        value += seam
          ? -42
          : Math.sin(Y * 4 + noise(X, Y, 34) * 6) * 4 +
            hash(Math.floor(u / 94), row, seed) * 23;
      } else {
        const row = Math.floor(Y / 24),
          u = (X + (tech ? 0 : (row % 2) * 20)) % 40,
          v = Y % 24;
        value +=
          (hash(Math.floor((X + (tech ? 0 : (row % 2) * 20)) / 40), row, seed) -
            0.5) *
            22 +
          (u < 1 || v < 1 ? -42 : u < 2 || v < 2 ? 27 : 0);
      }
      const shade = f
        ? Math.min(1, 0.32 + r / 21)
        : rim
          ? r < 2
            ? 1.38
            : r > 16
              ? 0.44
              : 1
          : green
            ? 0.74
            : 0.29 + 0.32 * Math.exp(-(r - 19) / 37);
      const base = f
        ? tech
          ? [128, 150, 155]
          : [153, 140, 116]
        : green
          ? [52, 91, 56]
          : rim
            ? [83, 90, 94]
            : [37, 47, 58];
      for (let j = 0; j < 3; j++)
        p[4 * i + j] = (base[j] + value) * shade * tint[j] + 5;
      p[i * 4 + 3] = (
        f ? layers?.hideFloor : rim ? layers?.hideWalls : layers?.hideTerrain
      )
        ? 0
        : 255;
      if (
        f &&
        r < 1 &&
        grain > 0.97 &&
        x > 30 * s &&
        y > 30 * s &&
        x < w - 30 * s &&
        y < h - 30 * s &&
        lamps.length < 12 &&
        lamps.every(([a, b]) => (x - a) ** 2 + (y - b) ** 2 > (130 * s) ** 2)
      )
        lamps.push([x, y]);
    }
  c.putImageData(d, 0, 0);
  c.globalCompositeOperation = "lighter";
  if (!layers?.hideLighting)
    for (const [x, y] of lamps) {
      const g = c.createRadialGradient(x, y, 0, x, y, 72 * s);
      for (const [t, col] of [
        [0, "#fff9c1"],
        [0.045, "#ffd96c"],
        [0.12, "#bc5817"],
        [0.38, "#582705"],
        [1, "#000000"],
      ] as const)
        g.addColorStop(
          t,
          tech
            ? col
                .replace("ffd96c", "80ffff")
                .replace("bc5817", "165498")
                .replace("582705", "052541")
            : col,
        );
      c.fillStyle = g;
      c.fillRect(x - 72 * s, y - 72 * s, 144 * s, 144 * s);
    }
  c.globalCompositeOperation = "source-over";
  if (grid) {
    c.fillStyle = "#ffffff36";
    for (let i = 0; i < Math.max(w, h); i += w / grid) {
      c.fillRect(i, 0, 1, h);
      c.fillRect(0, i, w, 1);
    }
  }
  return out;
}
