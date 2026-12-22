import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Keeper from "../src/components/shared/Keeper";
import type { Message } from "../src/lib/types/chat";
const m: Message = {
  role: "assistant",
  content: "test",
  media: { kind: "image", id: 1, prompt: "paint", seed: 2 },
};
function draw(thumb: string) {
  return renderToStaticMarkup(
    <Keeper
      activity="rest"
      pleased
      reply={{ ...m, images: [{ id: "x", name: "img", thumb }] }}
    />,
  );
}
it("presents thumbnail only", () => {
  expect(draw("data:image/png;base64,QQ==")).toContain("<image");
  expect(draw("https://test.invalid")).not.toContain("test.invalid");
  expect(draw("data:image/png;base64," + "x".repeat(300001))).not.toContain(
    "<image",
  );
});
it("omits secret rooms and other floors", () => {
  const m2: Message = {
    role: "assistant",
    content: "map",
    map: {
      kind: "map",
      theme: "dusk",
      grid: false,
      width: 42,
      layout: "cave",
      network: {
        nodes: [
          { label: "a", x: 1, y: 15 },
          { label: "b", x: 15, y: 17 },
          { label: "secret", secret: true, x: 36, y: 44 },
          { label: "upstairs", level: 1, x: 79, y: 80 },
        ],
        links: [
          [0, 1],
          [1, 2],
          [0, 3],
        ],
      },
    },
  };
  const svg = renderToStaticMarkup(
    <Keeper activity="rest" pleased reply={m2} />,
  );
  expect(svg).toContain("M1 15L15 17");
  expect(svg).not.toContain("L36 44");
  expect(svg).not.toContain("L79 80");
});
it("shows activity props", () => {
  for (const [activity, cls] of [
    ["draw", "ck-sketchbook"],
    ["map", "ck-fold"],
    ["music", "ck-instrument"],
  ] as const) {
    expect(
      renderToStaticMarkup(<Keeper activity={activity} pleased={false} />),
    ).toContain(cls);
  }
});
