import type { Node } from "../../lib/utils/maps";

// Furniture is rendered in room coordinates so it follows room moves,
// resizing, floor duplication and exports, including player-safe copies.
export function furnish(
  c: CanvasRenderingContext2D,
  node: Node,
  lighting: boolean,
) {
  if (!node.furnishing || node.furnishing === "Bare" || !node.radius) return;
  c.save();
  c.translate(node.x, node.y);
  c.scale(node.radius / 16, node.radius / 16);
  c.beginPath();
  if (node.rect) c.rect(-16, -13.6, 32, 27.2);
  else c.ellipse(0, 0, 16, 13.6, 0, 0, Math.PI * 2);
  c.clip();
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = "#1c17135e";
    c.fillRect(x + 0.35, y + 0.5, w, h);
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
    c.strokeStyle = "#2b221d";
    c.lineWidth = 0.25;
    c.strokeRect(x, y, w, h);
    c.fillStyle = "#fbd49855";
    c.fillRect(x + 0.15, y + 0.15, w - 0.3, 0.2);
  };
  const disc = (x: number, y: number, r: number, color: string) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#31251c";
    c.lineWidth = 0.22;
    c.stroke();
  };
  const rug = (x: number, y: number, w: number, h: number) => {
    box(x, y, w, h, "#743832");
    c.strokeStyle = "#e1ae67";
    c.lineWidth = 0.38;
    c.strokeRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4);
    for (let i = 1; i < w - 1; i += 1.2)
      for (const edge of [y, y + h]) c.fillRect(x + i, edge - 0.3, 0.32, 0.6);
  };
  const seat = (x: number, y: number) => box(x - 1, y - 1, 2, 2, "#b28150");
  const table = (x: number, y: number) => {
    box(x - 3, y - 6, 6, 12, "#99582c");
    for (let i = -1; i <= 1; i++)
      for (const side of [-1, 1]) {
        seat(x + side * 4.6, y + i * 4);
        disc(x + side * 1.8, y + i * 4, 0.72, "#d4cda2");
      }
    disc(x, y, 0.76, "#ffc673");
  };
  const lamp = (x: number, y: number) => {
    const g = c.createRadialGradient(x, y, 0.1, x, y, 6);
    g.addColorStop(0, "#ffdd8e");
    g.addColorStop(0.21, "#efab5577");
    g.addColorStop(1, "#e87d3400");
    c.fillStyle = g;
    c.fillRect(x - 6, y - 6, 12, 12);
  };
  switch (node.furnishing) {
    case "Dining hall":
      rug(-12, -9, 24, 18);
      table(-6, 0);
      table(6, 0);
      break;
    case "Kitchen":
      box(-14, -12, 10, 3, "#806f62");
      box(-14, -9, 3, 13, "#af8059");
      for (let i = 0; i < 3; i++) disc(-12 + i * 3, -10.5, 1.15, "#393534");
      box(6, -6, 5, 12, "#bda17e");
      for (let i = 0; i < 3; i++)
        disc(8, -4 + i * 3, 0.86, ["#dd934e", "#c45837", "#658c42"][i]);
      break;
    case "Bedroom":
      rug(-4, -7, 11, 15);
      box(-14, -11, 8, 13, "#795032");
      box(-13.5, -10.5, 7, 2.7, "#f1e4c4");
      box(-13.5, -7.5, 7, 9, "#32566e");
      box(8, -11, 6, 3, "#875339");
      seat(11, -6);
      break;
    case "Library":
      for (const x of [-14, 11]) {
        box(x, -11, 3, 22, "#56361e");
        for (let i = 0; i < 21; i++)
          box(
            x + 0.25,
            -10.6 + i,
            2.3,
            0.8,
            ["#984033", "#40635d", "#be944e", "#655075"][i % 4],
          );
      }
      rug(-7, -8, 14, 16);
      box(-5, -5, 10, 4, "#9d6330");
      seat(0, 1.2);
      box(-1, -4, 2, 2, "#fbe7ba");
      break;
    case "Storehouse":
      for (const x of [-11, -6, 7, 12])
        for (const y of [-8, -3, 6]) {
          if (x > 0) disc(x, y, 2, "#965626");
          else {
            box(x - 2, y - 2, 4, 4, "#9b6948");
            box(x - 1.8, y - 0.32, 3.6, 0.64, "#c1945e");
          }
        }
      break;
    case "Workshop":
      box(-13, -11, 10, 4, "#a0673b");
      box(-13, 7, 11, 4, "#805335");
      disc(10, -6, 3.7, "#443e35");
      disc(10, -6, 2.8, "#c05924");
      disc(10, -6, 1.6, "#ffce60");
      box(3, 3, 4, 2, "#555866");
      seat(-9, -5);
      break;
    case "Chapel":
      rug(-3, -8, 6, 18);
      box(-4, -11, 8, 3, "#c1b6a2");
      for (let j = 0; j < 4; j++)
        for (const x of [-13, 5]) box(x, -4 + j * 4, 8, 1.7, "#885236");
      break;
    case "Garden":
      box(-15, -12, 30, 24, "#475e32");
      for (let j = 0; j < 4; j++)
        for (const x of [-12, 7]) {
          box(x, -10 + j * 5.5, 5, 4, "#503f30");
          disc(x + 2.5, -8 + j * 5.5, 1.75, "#70a251");
        }
      disc(0, 0, 4, "#b1aa8c");
      disc(0, 0, 3.3, "#37809a");
      break;
  }
  if (lighting && node.furnishing !== "Garden") {
    lamp(-12, -10);
    lamp(12, 10);
  }
  c.restore();
}
