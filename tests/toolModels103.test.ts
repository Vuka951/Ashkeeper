import { test, expect, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import { runTask } from "../src/lib/queries/creative";
import { imageScene } from "../src/lib/utils/mediaPlan";
import type { Task } from "../src/lib/utils/plan";
import {
  imageChoices,
  imageEngine,
  needsAce,
  pinEngine,
} from "../src/lib/utils/toolPreferences";

vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {},
  invoke: vi.fn(async (cmd: string) => {
    if (cmd === "song_ready") return true;
    if (cmd === "sing") return { id: 25, seconds: 20 };
    throw Error("Unexpected " + cmd);
  }),
}));

const art: Task = {
  type: "image",
  prompt: "A river city",
  seconds: 1,
  image: { model: "dreamshaper", style: "overhead", frame: "wide" },
};
const music: Task = {
  type: "music",
  prompt: "A quiet song without vocals",
  seconds: 20,
};
test("Manual image engines override the planner, explicit retries override preferences", () => {
  const pin = pinEngine(art, { image: "turbo" });
  expect(
    imageScene(pin, art.prompt, 17, ["dreamshaper", "turbo"]),
  ).toMatchObject({
    variant: "turbo",
    controls: { size: [768, 512] },
    seed: 17,
  });
  expect(pinEngine(pin, { image: "dreamshaper" })).toBe(pin);
  expect(() => imageScene(pin, art.prompt, 17, ["dreamshaper"])).toThrow(
    /missing/,
  );
  expect(imageScene(art, art.prompt, 17, ["turbo"])).toMatchObject({
    variant: "turbo",
  });
});
test("Only locally installed checkpoints can override the standard model", () => {
  const inventory = [{ id: "sdxl-oak", title: "Oak" }];
  const pin = pinEngine(art, { image: "sdxl-oak" });
  expect(imageScene(pin, art.prompt, 17, [], inventory)).toMatchObject({
    variant: "dreamshaper",
    checkpoint: "sdxl-oak",
    model_name: "Oak",
  });
  expect(() => imageScene(pin, art.prompt, 17, ["turbo"])).toThrow(/missing/);
  expect(imageEngine("sd15-../../fake")).toBe(false);
  expect(
    imageChoices({
      installed: [],
      checkpoints: [{ id: "addon-x", title: "Addon" }],
    }),
  ).toEqual([]);
});
test("Music choices never convert a vocal, effect or short clip to an ACE-Step song", () => {
  expect(
    pinEngine({ ...music, type: "song" }, { music: "stable" }).engine,
  ).toBeUndefined();
  expect(
    pinEngine({ ...music, type: "sfx" }, { music: "ace", sfx: "stable" })
      .engine,
  ).toBe("stable");
  expect(needsAce(music, { song: true, music: false })).toBe(true);
  expect(needsAce(music, { song: true, music: true })).toBe(false);
  expect(needsAce({ ...music, seconds: 4 }, { song: true, music: false })).toBe(
    false,
  );
  expect(() => needsAce({ ...music, engine: "ace", seconds: 4 })).toThrow(
    /10 seconds/,
  );
});
test("Instrumental generation uses the installed ACE-Step branch without writing lyrics", async () => {
  const output = await runTask(
    pinEngine(music, { music: "ace" }),
    undefined,
    undefined,
    "",
  );
  expect(invoke).toHaveBeenCalledWith(
    "sing",
    expect.objectContaining({ lyrics: "[Instrumental]" }),
  );
  expect(output.media?.lyrics).toBeUndefined();
  expect(output.media?.musicEngine).toBe("ace");
  expect(output.audio?.[0].kind).toBe("music");
});
