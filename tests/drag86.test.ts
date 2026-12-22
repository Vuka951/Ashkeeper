import { test, expect, vi } from "vitest";
import { mergeMedia } from "../src/components/chat/shelfDrag";
import { sceneLinks } from "../src/lib/utils/mediaLinks";
import type { Attachment } from "../src/lib/types/chat";
import type { Artwork } from "../src/lib/queries/useCanvas";

const take = {
  id: 1,
  kind: "music" as const,
  prompt: "Wind",
  seconds: 20,
  seed: 1,
  created: 0,
  elapsed: 0,
};
const picture = { id: 9, request: { prompt: "Island" } } as Artwork;
const images = (...ids: string[]): Attachment => ({
  name: "Canvas",
  text: "",
  images: ids.map((id) => ({ id, name: "Image", thumb: "thumbnail" })),
});
const sound = (...ids: number[]): Attachment => ({
  name: "Studio",
  text: "",
  audio: ids.map((id) => ({ ...take, id, analysis: "Audio" })),
});

test("dragging combines only same-type media and preserves existing items", async () => {
  const original = images("a", "b");
  const merged = await mergeMedia(
    original,
    async () => images("c", "d"),
    true,
    picture,
  );
  expect(merged.images?.map((p) => p.id)).toEqual(["a", "b", "c", "d"]);
  expect(original.images).toHaveLength(2);
  const audio = await mergeMedia(sound(2), async () => sound(1), true, take);
  expect(audio.audio?.map((a) => a.id)).toEqual([2, 1]);
  await expect(
    mergeMedia(original, async () => images("a"), true),
  ).rejects.toThrow("already");
  await expect(
    mergeMedia(original, async () => sound(1), true),
  ).rejects.toThrow("another kind");
});
test("rejects mixed, locked, duplicate and excessive drops before loading media", async () => {
  const load = vi.fn(async () => sound(1));
  for (const item of [
    images("a"),
    sound(1),
    sound(2, 3),
    { text: "notes", name: "Notes" },
  ]) {
    await expect(mergeMedia(item, load, true, take)).rejects.toThrow();
  }
  await expect(mergeMedia(null, load, false, take)).rejects.toThrow("Library");
  await expect(
    mergeMedia(images("a", "b", "c", "d"), load, true, picture),
  ).rejects.toThrow("four images");
  expect(load).not.toHaveBeenCalled();
});
test("scene destinations enforce workspace membership and preserve imported artwork", () => {
  const scene = { cues: [2], ambience: 1 };
  expect(sceneLinks(take, scene, [], [])).toEqual([]);
  expect(sceneLinks(picture, scene, [], [take])).toEqual([]);
  expect(
    sceneLinks(
      picture,
      { ...scene, art: "data:image/png;base64,abc" },
      [picture],
      [],
    ),
  ).toEqual([]);
  expect(sceneLinks(picture, scene, [picture], [])[0].change).toEqual({
    image: 9,
  });
  expect(sceneLinks(take, scene, [], [take]).map((c) => c.change)).toEqual([
    { music: 1 },
    { cues: [2, 1] },
  ]);
  expect(
    sceneLinks(take, { ...scene, cues: [1], music: 1 }, [], [take]),
  ).toEqual([]);
  expect(scene.cues).toEqual([2]);
});
