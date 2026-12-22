import type { MapRecipe } from "../../lib/utils/maps";
import { marksFor } from "../../lib/utils/mapMarks";

export function drawMarks(
  c: CanvasRenderingContext2D,
  m: MapRecipe,
  floorMask: boolean,
) {
  c.save();
  c.lineJoin = c.lineCap = "round";
  for (const { kind, points } of marksFor(m)) {
    const [x, y] = points[0];
    if (kind === "Road" && m.hideTerrain) continue;
    if (
      kind !== "Road" &&
      floorMask !== (kind === "Room" || kind === "Passage")
    )
      continue;
    c.save();
    c.beginPath();
    c.moveTo(x, y);
    for (const [a, b] of points.slice(1)) c.lineTo(a, b);
    c.strokeStyle = "#251919";
    c.lineWidth = 0.32;
    switch (kind) {
      case "Room":
        c.closePath();
        c.fillStyle = "white";
        c.fill();
        break;
      case "Passage":
        c.strokeStyle = "white";
        c.lineWidth =
          m.width * (m.network && m.network.nodes.length > 8 ? 0.25 : 0.4);
        c.stroke();
        break;
      case "Wall":
        if (!m.hideWalls) {
          c.lineWidth = 1.6;
          c.stroke();
          c.strokeStyle = "#938579";
          c.lineWidth = 1;
          c.stroke();
          c.strokeStyle = "#6b5d54";
          c.setLineDash([0.2, 1.8]);
          c.stroke();
        }
        break;
      case "Road":
      case "Cliff": {
        if (m.hideTerrain) break;
        if (floorMask) {
          c.lineWidth = 5;
          c.strokeStyle = "white";
          c.stroke();
          break;
        }
        const cliff = kind === "Cliff";
        c.lineWidth = cliff ? 3 : 5;
        c.strokeStyle = cliff ? "#473e37" : "#775433";
        c.stroke();
        c.lineWidth = cliff ? 2.3 : 4.5;
        c.strokeStyle = cliff ? "#938d81" : "#c1965f";
        c.stroke();
        c.setLineDash(cliff ? [0.6, 1, 0.3, 1.4] : [1.4, 0.7]);
        c.lineCap = "butt";
        c.lineWidth = cliff ? 4.7 : 2.4;
        c.strokeStyle = cliff ? "#383129" : "#a47c51";
        c.stroke();
        break;
      }
      case "Sand":
      case "Pond":
      case "Meadow": {
        const water = kind === "Pond";
        if (water ? m.hideWater : m.hideTerrain) break;
        c.closePath();
        c.fillStyle = water
          ? "#235874"
          : kind === "Sand"
            ? "#c79855"
            : "#4d6c38";
        c.fill();
        c.strokeStyle = water
          ? "#62b9ce"
          : kind === "Sand"
            ? "#fbd596"
            : "#87a955";
        c.lineWidth = 0.55;
        c.stroke();
        c.clip();
        c.lineWidth = 0.18;
        for (let i = 0; i < 950; i++) {
          const a = (i * 41.257) % 100,
            b = (i * 23.939) % 100;
          c.beginPath();
          c.moveTo(a, b);
          if (water || kind === "Sand")
            c.quadraticCurveTo(a + 0.7, b + 0.38, a + 1.6, b);
          else {
            c.lineTo(a + 0.28, b + 0.7);
            c.lineTo(a + 0.52, b - 0.1);
          }
          c.stroke();
        }
        break;
      }
      case "River":
        if (!m.hideWater) {
          c.lineWidth = 4.5;
          c.strokeStyle = "#473e34";
          c.stroke();
          c.lineWidth = 4;
          c.strokeStyle = "#55b5d9";
          c.stroke();
          c.lineWidth = 3.3;
          c.strokeStyle = "#215d7f";
          c.stroke();
          c.lineWidth = 0.25;
          c.strokeStyle = "#9ddcec";
          c.setLineDash([1.2, 2, 1, 6]);
          c.stroke();
        }
        break;
      case "Trees":
        if (!m.hideTerrain) {
          for (let i = 0; i < 8; i++) {
            const a = x + Math.sin(i * 2.4) * i * 0.55,
              b = y + Math.cos(i * 2.4) * i * 0.55;
            c.beginPath();
            c.arc(a, b, 1.9, 0, Math.PI * 2);
            c.fillStyle = "#192e1e";
            c.fill();
            c.beginPath();
            c.arc(a - 0.2, b - 0.4, 1.55, 0, Math.PI * 2);
            c.fillStyle = i % 2 ? "#46673d" : "#5a813f";
            c.fill();
            c.beginPath();
            c.arc(a - 0.6, b - 0.8, 0.75, 0, Math.PI * 2);
            c.fillStyle = "#99ad58";
            c.fill();
          }
        }
        break;
      case "Torch":
        if (!m.hideLighting) {
          const glow = c.createRadialGradient(x, y, 0, x, y, 10);
          glow.addColorStop(0, "#fffacc");
          glow.addColorStop(0.2, "#ffb35abd");
          glow.addColorStop(1, "#da621000");
          c.fillStyle = glow;
          c.fillRect(x - 10, y - 10, 20, 20);
        }
        break;
      case "Door":
        if (!m.hideObjects) {
          c.fillStyle = "#a76c47";
          c.fillRect(x - 0.65, y - 3, 1.3, 6);
          c.strokeRect(x - 0.65, y - 3, 1.3, 6);
        }
        break;
      case "Table":
      case "Bed":
        if (!m.hideObjects) {
          c.fillStyle = "#995b34";
          c.fillRect(x - 2, y - 3, 4, 6);
          c.strokeRect(x - 2, y - 3, 4, 6);
          if (kind === "Bed") {
            c.fillStyle = "#f7e4c3";
            c.fillRect(x - 1.6, y - 2.6, 3.2, 1.6);
            c.fillStyle = "#943e3a";
            c.fillRect(x - 1.7, y - 0.8, 3.4, 3.4);
          } else {
            c.fillStyle = "#d4935f";
            for (const yy of [-1, 1])
              for (const xx of [-3, 3]) {
                c.fillRect(x + xx - 0.8, y + yy - 0.8, 1.6, 1.6);
                c.strokeRect(x + xx - 0.8, y + yy - 0.8, 1.6, 1.6);
              }
          }
        }
    }
    c.restore();
  }
  c.restore();
}
