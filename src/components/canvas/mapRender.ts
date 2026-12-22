import { atlasSurface } from "./atlas";
import { doorAngle, corridorSpan } from "../../lib/utils/mapFixtures";
import { furnish } from "./furnish";
import { drawMarks } from "./drawMarks";
import { floorNetwork } from "../../lib/utils/maps";
import { plan, terrain } from "./terrain";
import { surface } from "./Drawing";
import type { MapRecipe } from "../../lib/utils/maps";
export function renderMap(
  m: MapRecipe,
  mode: "player" | "gm" | "mask" | "transparent" = "player",
  side = m.side ?? 768,
) {
  const network =
    m.layout === "Connected" &&
    m.network &&
    floorNetwork(m.network, m.floor ?? 0);
  const atlas = !!m.atlas && network;
  const mask = atlas
    ? atlasSurface(m, atlas, side, side, true, mode === "player")
    : network
      ? surface(side, side)
      : plan(side, side, m.layout, m.width, 50, 50, surface(1, 1));
  const scale = side / 100;
  if (network && !atlas) {
    const c = mask.getContext("2d")!;
    c.save();
    c.scale(scale, scale);
    c.fillStyle = "black";
    c.fillRect(0, 0, 100, 100);
    c.fillStyle = c.strokeStyle = "white";
    c.lineWidth = corridorSpan(m.width, network);
    c.lineCap = c.lineJoin = "round";
    const { nodes, links } = network;
    for (const [a, b] of links) {
      const u = nodes[a],
        v = nodes[b];
      if (!u || !v || (mode === "player" && (u.secret || v.secret))) continue;
      c.beginPath();
      c.moveTo(u.x, u.y);
      if (m.curved)
        c.bezierCurveTo((u.x + v.x) / 2, u.y, (u.x + v.x) / 2, v.y, v.x, v.y);
      else c.lineTo(v.x, v.y);
      c.stroke();
    }
    for (const n of nodes)
      if (n.radius && (!n.secret || mode !== "player")) {
        c.beginPath();
        if (n.rect)
          c.rect(
            n.x - n.radius,
            n.y - n.radius * 0.85,
            n.radius * 2,
            n.radius * 1.7,
          );
        else c.ellipse(n.x, n.y, n.radius, n.radius * 0.85, 0, 0, Math.PI * 2);
        c.fill();
      }
    c.restore();
  }
  if (m.marks?.length) {
    const ctx = mask.getContext("2d")!;
    ctx.save();
    ctx.scale(scale, scale);
    drawMarks(ctx, m, true);
    ctx.restore();
  }
  if (mode === "mask") return mask;
  const out = atlas
    ? atlasSurface(m, atlas, side, side, false, mode === "player")
    : terrain(
        mask,
        m.theme,
        m.seed ?? 1,
        m.grid ? (m.columns ?? 16) : 0,
        m.lock ?? !!network,
        m,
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
  if (m.lake && !m.hideWater) {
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
  if (network) {
    for (const n of network.nodes) {
      if (!m.hideObjects && (!n.secret || mode !== "player"))
        furnish(c, n, !m.hideLighting);
      if (
        (n.secret && mode === "player") ||
        !n.feature ||
        n.feature === "Plain"
      )
        continue;
      if (
        (n.feature === "Water"
          ? m.hideWater
          : ["Torch", "Crystal"].includes(n.feature)
            ? m.hideLighting
            : ["Trap", "Key", "Chest", "Fog", "Pit"].includes(n.feature)
              ? m.hideGameplay
              : m.hideObjects) ||
        (mode === "player" && n.feature === "Trap")
      )
        continue;
      c.save();
      c.translate(n.x, n.y);
      c.fillStyle = "#9f6838";
      c.strokeStyle = "#251912";
      c.lineWidth = 0.32;
      switch (n.feature) {
        case "Stairs":
        case "Bridge":
          c.fillStyle = n.feature === "Bridge" ? "#a47242" : "#b9b4a2";
          for (let i = 0; i < 6; i++) {
            c.fillRect(-2, i * 0.7 - 2, 4, 0.7);
            c.strokeRect(-2, i * 0.7 - 2, 4, 0.7);
          }
          break;
        case "Door":
        case "Locked door": {
          const span = corridorSpan(m.width, network);
          c.rotate(doorAngle(network, n));
          c.fillRect(-0.65, -span / 2, 1.3, span);
          c.strokeRect(-0.65, -span / 2, 1.3, span);
          if (n.feature === "Locked door") {
            c.fillStyle = "#fac55c";
            c.fillRect(-1, -0.8, 2, 1.6);
          }
          break;
        }
        case "Trap":
        case "Key":
        case "Altar":
        case "Rubble":
        case "Ladder":
        case "Pillar": {
          c.fillStyle = "#fbdb90";
          c.font = "bold 5px sans-serif";
          c.textAlign = "center";
          const symbol = {
            Trap: "⚠",
            Key: "⚿",
            Altar: "▲",
            Rubble: "∴",
            Ladder: "≡",
            Pillar: "◉",
          }[n.feature];
          c.strokeText(symbol, 0, 1.5);
          c.fillText(symbol, 0, 1.5);
          break;
        }
        case "Crystal":
        case "Torch": {
          const g = c.createRadialGradient(0, 0, 0.2, 0, 0, 10);
          g.addColorStop(0, "#fff9b0");
          g.addColorStop(
            0.24,
            n.feature === "Crystal" ? "#4eeaffcc" : "#ff9b36bb",
          );
          g.addColorStop(
            1,
            n.feature === "Crystal" ? "#1278e400" : "#e4781200",
          );
          c.fillStyle = g;
          c.fillRect(-10, -10, 20, 20);
          break;
        }
        case "Chest":
          c.fillRect(-2, -1, 4, 2);
          c.strokeRect(-2, -1, 4, 2);
          c.fillStyle = "#e9be55";
          c.fillRect(-0.4, -1, 0.8, 2);
          break;
        default:
          c.fillStyle =
            n.feature === "Water"
              ? "#147babcc"
              : n.feature === "Fog" && mode === "gm"
                ? "#30334088"
                : "#090912";
          c.beginPath();
          c.arc(0, 0, n.radius ?? 4, 0, Math.PI * 2);
          c.fill();
      }
      c.restore();
    }
  }
  drawMarks(c, m, false);
  if (mode === "gm" && network && !m.hideLabels) {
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
