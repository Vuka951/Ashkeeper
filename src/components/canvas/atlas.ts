import type { MapRecipe, Network } from "../../lib/utils/maps";
import { randomFrom } from "../../lib/utils/atlas";

// Render the same geometry into a full map, a walkable mask or a low-cost
// image reference. Keep every detail deterministic across zoom and export.
export function atlasSurface(
  m: MapRecipe,
  net: Network,
  w: number,
  h: number,
  mask = false,
  player = true,
) {
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const c = out.getContext("2d")!,
    random = randomFrom(m.seed ?? 1),
    a = m.atlas!;
  const dense = a.scale === "City",
    wild = a.scale === "Wilderness",
    regional = a.scale === "Region";
  const width = Math.max(1, Math.min(7, m.width));
  const point = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  c.scale(w / 100, h / 100);
  c.fillStyle = mask
    ? "black"
    : m.hideTerrain
      ? "#d1ba8f"
      : wild
        ? "#83975e"
        : "#bdba82";
  c.fillRect(0, 0, 100, 100);
  c.lineCap = c.lineJoin = "round";
  const nodes = net.nodes,
    links = net.links.filter(
      ([s, t]) =>
        nodes[s] &&
        nodes[t] &&
        !(player && (nodes[s].secret || nodes[t].secret)),
    );
  const water = (y: number) =>
    61 + 6 * Math.sin(y * 0.091) + 4 * Math.cos(y * 0.14);
  const river = a.river && !m.hideWater;
  if (!mask && !m.hideTerrain) {
    for (let i = 0; i < 600; i++) {
      const x = random() * 100,
        y = random() * 100;
      point(x, y, 1 + random() * 5, random() > 0.5 ? "#fff0ad20" : "#475d3312");
    }
    for (let i = 0; i < 2100; i++) {
      const x = random() * 100,
        y = random() * 100;
      if (
        !wild &&
        Math.hypot(x - 50, y - 50) < (dense ? 44 : 19) &&
        random() < 0.94
      )
        continue;
      const r = (0.33 + random() * 0.97) * (regional ? 0.65 : 1);
      point(x + 0.36, y + 0.48, r, "#34462d70");
      point(x, y, r, "#40593d");
      point(
        x - 0.13,
        y - 0.19,
        r * 0.81,
        random() > 0.5 ? "#608459" : "#809747",
      );
      point(x - r * 0.28, y - r * 0.46, r * 0.38, "#b7b86580");
    }
  }
  if (!mask && river) {
    for (const [color, size] of [
      ["#6e7353", 7],
      ["#d7c78c", 6.4],
      ["#397a86", 5.5],
      ["#6ca8ac", 4.2],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = size;
      c.beginPath();
      for (let y = -1; y < 102; y++) c.lineTo(water(y), y);
      c.stroke();
    }
  }
  if (!mask && a.walls && !m.hideWalls) {
    for (const [color, size] of [
      ["#594035", 2.5],
      ["#c9ae8a", 1.65],
    ] as const) {
      c.beginPath();
      c.strokeStyle = color;
      c.lineWidth = size;
      for (let i = 0; i <= 16; i++) {
        const t = (i * Math.PI) / 8,
          x = 50 + 46 * Math.cos(t),
          y = 50 + 44 * Math.sin(t);
        c.lineTo(x, y);
      }
      c.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const t = (i * Math.PI) / 8,
        x = 50 + 46 * Math.cos(t),
        y = 50 + 44 * Math.sin(t);
      point(x, y, 2, "#624537");
      point(x, y, 1.52, "#cab08d");
      point(x, y, 1.08, "#854737");
    }
  }
  if (!mask && !m.hideObjects && !wild) {
    const roofs = [
      "#ae5732",
      "#bf6540",
      "#a7412e",
      "#d58954",
      "#68777c",
      "#98634b",
    ];
    const occupied = new Set<number>();
    const roof = (x: number, y: number, r: number, t: number) => {
      if (river && Math.abs(x - water(y)) < 3.4 + r) return;
      if (a.walls && Math.hypot((x - 50) / 43, (y - 50) / 41) > 1) return;
      const cell = Math.round(y) * 256 + Math.round(x);
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if (dx * dx + dy * dy <= 5 && occupied.has(cell + dy * 256 + dx))
            return;
      occupied.add(cell);
      c.save();
      c.translate(x, y);
      c.rotate(t);
      c.fillStyle = "#543a2d70";
      c.fillRect(-r + 0.44, -r * 0.7 + 0.61, 2 * r, 1.4 * r);
      c.fillStyle = roofs[Math.floor(random() * roofs.length)];
      c.fillRect(-r, -r * 0.7, 2 * r, 1.4 * r);
      c.strokeStyle = "#55392e";
      c.lineWidth = 0.2;
      c.strokeRect(-r, -r * 0.7, 2 * r, 1.4 * r);
      c.fillStyle = "#ffe7ad73";
      c.fillRect(-r, -r * 0.67, 2 * r, 0.67 * r);
      c.fillStyle = "#37172050";
      c.beginPath();
      c.moveTo(r, -0.7 * r);
      c.lineTo(0.48 * r, 0);
      c.lineTo(r, 0.7 * r);
      c.fill();
      c.restore();
    };
    for (const [s, t] of links) {
      if (a.walls && [s, t].some((id) => / gate$/.test(nodes[id].label)))
        continue;
      const u = nodes[s],
        v = nodes[t],
        ang = Math.atan2(v.y - u.y, v.x - u.x),
        length = Math.hypot(v.x - u.x, v.y - u.y);
      for (const side of [-1, 1])
        for (let row = 0; row < (dense ? 2 : 1); row++) {
          for (let d = 3; d < Math.min(150, length - 2); d += 3.18) {
            if (random() > (dense ? 0.94 : regional ? 0.22 : 0.42)) continue;
            const offset =
              side * (width / 2 + 1.6 + row * 2.85 + random() * 0.56);
            roof(
              u.x + d * Math.cos(ang) - offset * Math.sin(ang),
              u.y + d * Math.sin(ang) + offset * Math.cos(ang),
              (regional ? 0.7 : 1.04) + random() * 0.41,
              ang,
            );
          }
        }
    }
  }
  if (mask || !m.hideFloor) {
    for (const outline of [true, false])
      for (const [s, t] of links) {
        const u = nodes[s],
          v = nodes[t];
        const bridge = river && (u.x - water(u.y)) * (v.x - water(v.y)) < 0;
        {
          const color = outline
            ? bridge
              ? "#5d4031"
              : "#9d805b"
            : bridge
              ? "#c18a51"
              : "#ecd09b";
          const size = width + (outline ? 0.47 : 0);
          c.lineWidth = size;
          c.strokeStyle = mask ? "white" : color;
          c.beginPath();
          c.moveTo(u.x, u.y);
          c.lineTo(v.x, v.y);
          c.stroke();
        }
      }
    for (const n of nodes) {
      if (player && n.secret) continue;
      if (n.radius) point(n.x, n.y, n.radius, mask ? "white" : "#efd3a1");
      if (!mask && !m.hideObjects && !wild && (n.radius || regional)) {
        point(n.x + 0.3, n.y + 0.4, 2.1, "#73543d");
        point(n.x, n.y, 2, "#f2dfb6");
        point(n.x, n.y, 1.46, regional ? "#b35132" : "#428894");
        point(n.x, n.y, 0.64, "#f2dfb6");
      }
    }
  }
  if (m.grid && !mask) {
    c.strokeStyle = "#35262050";
    c.lineWidth = 0.12;
    for (
      let i = 0;
      i < 100;
      i += 100 / Math.max(1, Math.min(100, m.columns ?? 16))
    ) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i, 100);
      c.moveTo(0, i);
      c.lineTo(100, i);
      c.stroke();
    }
  }
  c.resetTransform();
  return out;
}
