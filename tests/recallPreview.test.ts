import { expect, it } from "vitest";
import { previewRecall } from "../src/lib/utils/recallPreview";

it("keeps excluded, restricted, expired and other projects out of preview text", () => {
  const items = [
    "Language: Finnish",
    "Language: German",
    "Other",
    "Excluded",
    "Restricted",
    "Expired",
  ].map((text, id) => ({
    text,
    id,
    project: id === 1 ? "p" : id === 2 ? "q" : null,
    tag: id === 4 ? "@only Writer" : undefined,
    expires: id === 5 ? 1 : undefined,
  }));
  const preview = previewRecall(
    items,
    "p",
    undefined,
    [3],
    "Which language?",
    500,
  );
  expect(preview).toMatchObject({
    chosen: [items[1]],
    restricted: 1,
    excluded: 1,
    omitted: 1,
  });
  expect(JSON.stringify(preview)).not.toMatch(
    /Finnish|Restricted|Excluded|Expired|Other/,
  );
  expect(
    previewRecall(items, "p", "writer", [3], "Which language?", 0).chosen,
  ).toHaveLength(0);
});
