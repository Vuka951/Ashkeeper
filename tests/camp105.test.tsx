import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Keeper from "../src/components/shared/Keeper";
import type { Message } from "../src/lib/types/chat";
import { picturePairs } from "../src/lib/utils/picturePairs";

const drawing = (id: number): Message => ({
  role: "assistant",
  content: "",
  media: { kind: "image", id, prompt: "cottage", seed: id },
  images: [
    { id: String(id), name: "drawing", thumb: "data:image/png;base64,QQ==" },
  ],
});

it("finds earlier drawings outside the visible window and skips attachments", () => {
  const attachment: Message = {
    role: "user",
    content: "notes",
    images: [{ id: "private", name: "photo", thumb: "abc" }],
  };
  const messages = [
    drawing(1),
    attachment,
    { ...drawing(2), media: undefined },
    drawing(3),
    drawing(4),
  ];
  expect(picturePairs(messages, 2, 5).map((m) => m?.id)).toEqual([
    undefined,
    "1",
    "3",
  ]);
  expect(picturePairs(messages, 1, 2)).toEqual([]);
  expect(picturePairs([attachment, drawing(3)], 0, 2)[1]).toBeUndefined();
});
it("reserves the delighted flourish for completed creations", () => {
  const ready = renderToStaticMarkup(
    <Keeper activity="rest" pleased reply={drawing(2)} />,
  );
  expect(ready).toContain("ck-delight");
  expect(ready).toContain("ck-tada");
  expect(
    renderToStaticMarkup(<Keeper activity="rest" pleased />),
  ).not.toContain("ck-delight");
});
