import { plan, terrain } from "./terrain";
import { surface } from "./Drawing";
import type { MapRecipe } from "../../lib/utils/maps";
export function renderMap(
  m: MapRecipe,
  mode: "player" | "gm" | "mask" | "transparent" = "player",
  side = m.side ?? 768,
) {
  const network = m.layout === "Connected" && m.network;
  const mask = network
    ? surface(side, side)
    : plan(side, side, m.layout, m.width, 50, 50, surface(1, 1));
  const scale = side / 100;
  if (network) {
    const c = mask.getContext("2d")!;
    c.save();
    c.scale(scale, scale);
    c.fillStyle = "black";
    c.fillRect(0, 0, 100, 100);
    c.fillStyle = c.strokeStyle = "white";
    c.lineWidth = m.width * (network.nodes.length > 8 ? 0.25 : 0.4);
    c.lineCap = c.lineJoin = "round";
    const { nodes, links } = network;
    for (const [a, b] of links) {
      const u = nodes[a],
        v = nodes[b];
      if (!u || !v || (mode === "player" && (u.secret || v.secret))) continue;
      c.beginPath();
      c.moveTo(u.x, u.y);
      c.lineTo(v.x, v.y);
      c.stroke();
    }
    for (const n of nodes)
      if (n.radius && (!n.secret || mode !== "player")) {
        c.beginPath();
        c.ellipse(n.x, n.y, n.radius, n.radius * 0.85, 0, 0, Math.PI * 2);
        c.fill();
      }
    c.restore();
  }
  if (mode === "mask") return mask;
  const out = terrain(
    mask,
    m.theme,
    m.seed ?? 1,
    m.grid ? (m.columns ?? 16) : 0,
    m.lock ?? !!network,
  );
  const c = out.getContext("2d")!;
  if (mode === "transparent") {
    const image = c.getImageData(0, 0, side, side),
      alpha = mask.getContext("2d")!.getImageData(0, 0, side, side);
    for (let i = 3; i < image.data.length; i += 4)
      image.data[i] = alpha.data[i - 1];
    c.putImageData(image, 0, 0);
  }
  c.scale(scale, scale);
  const target = network
    ? network.nodes.findLast((n) => !!n.radius && !n.secret)
    : undefined;
  if (m.lake) {
    c.fillStyle = "#147babcc";
    c.strokeStyle = "#89eaff";
    c.lineWidth = 0.25;
    c.beginPath();
    c.ellipse(
      target?.x ?? 50,
      target?.y ?? 50,
      (target?.radius ?? 12) * 0.63,
      (target?.radius ?? 12) * 0.37,
      -0.3,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.stroke();
  }
  if (m.mushrooms) {
    const pixels = mask.getContext("2d")!.getImageData(0, 0, side, side).data;
    for (let i = 1; i < 280; i++) {
      const x = (i * 31.73) % 100,
        y = (i * 67.32) % 100;
      if (!pixels[4 * (Math.floor(y * scale) * side + Math.floor(x * scale))])
        continue;
      c.fillStyle = "#82ffdd";
      c.shadowColor = "#12eec1";
      c.shadowBlur = scale;
      c.beginPath();
      c.arc(x, y, 0.4, 0, Math.PI * 2);
      c.fill();
    }
    c.shadowBlur = 0;
  }
  if (mode === "gm" && network) {
    c.font = "bold 2px sans-serif";
    c.lineWidth = 0.55;
    c.strokeStyle = "#181625";
    c.fillStyle = "white";
    for (const n of network.nodes) {
      const x = Math.min(n.x, 84);
      c.strokeText(n.label, x, n.y);
      c.fillText(n.label, x, n.y);
    }
  }
  return out;
}
