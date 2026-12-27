import { expect, test } from "vitest";
import { spokenText } from "../src/lib/utils/speech";
import { sentenceBuffer } from "../src/lib/utils/speechFlow";

function stream(text: string, width: number) {
  const heard: string[] = [];
  const push = sentenceBuffer((s) => heard.push(s));
  for (let n = 0; n < text.length; n += width) push(text.slice(n, n + width));
  push("", true);
  return heard;
}

test("skip code and speak the surrounding paragraphs regardless of token boundaries", () => {
  const text =
    "Try this.\r\n  ~~~~py\nprint('No!')\n~~~\nNo. More!\n~~~~\nDr. Grey asks… Why?\n```ts\nunfinished. Secret.";
  expect(spokenText(text)).not.toMatch(/print|Secret|More/);
  for (const width of [1, 2, 7, 500])
    expect(stream(text, width).join(" ")).toBe(
      "Try this. Code block. Dr. Grey asks… Why? Code block.",
    );
});

test("read numbered items and link labels without chopping the item number", () => {
  const text = "1. [Why? Read on.](https://test.dev/x)\n2. Cost is 2.50.";
  for (const width of [1, 5, 50])
    expect(stream(text, width)).toEqual([
      "1. Why? Read on.",
      "2. Cost is 2.50.",
    ]);
});

test("speech boundaries are identical for buffered replies and streamed tokens", () => {
  const text = "Yes! Dr. Smith?\n3.14… Well.\n你好！再见。";
  for (const size of [1, 3, 200])
    expect(stream(text, size)).toEqual([
      "Yes!",
      "Dr. Smith?",
      "3.14…",
      "Well.",
      "你好！",
      "再见。",
    ]);
});
