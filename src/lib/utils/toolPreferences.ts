import { imageModels, type ImageModel } from "../constants/canvas";
import type { Task } from "./plan";

export type ImageEngine = ImageModel | `sd15-${string}` | `sdxl-${string}`;
export type MusicEngine = "stable" | "ace";
export type ImageInventory = {
  installed: ImageModel[];
  checkpoints?: { id: string; title: string }[];
};
export type ToolChoice = {
  image?: ImageEngine;
  music?: MusicEngine;
  sfx?: "stable";
};
export function imageEngine(value?: string | null): value is ImageEngine {
  return (
    !!value &&
    (imageModels.some((m) => m.id === value) ||
      /^(sd15|sdxl)-[\w-]+$/.test(value))
  );
}

export function imageChoices(inventory: ImageInventory) {
  const builtIn: { id: ImageEngine; name: string }[] = imageModels.filter((m) =>
    inventory.installed.includes(m.id),
  );
  return builtIn.concat(
    (inventory.checkpoints ?? []).flatMap((m) =>
      imageEngine(m.id) ? [{ id: m.id, name: m.title }] : [],
    ),
  );
}

export function readChoices(): ToolChoice {
  const image = localStorage.getItem("creation.engine.image");
  const music = localStorage.getItem("creation.engine.music");
  return {
    image: imageEngine(image) ? image : undefined,
    music: music === "ace" || music === "stable" ? music : undefined,
    sfx:
      localStorage.getItem("creation.engine.sfx") === "stable"
        ? "stable"
        : undefined,
  };
}

export function setChoice<K extends keyof ToolChoice>(
  key: K,
  id: ToolChoice[K],
) {
  const field = "creation.engine." + key;
  if (id) localStorage.setItem(field, id);
  else localStorage.removeItem(field);
  window.dispatchEvent(new Event("creation-engine-change"));
}

// Freeze explicit choices with the plan. Recovery and queued jobs keep their
// original engines, and a one-off retry never changes the default.
export function pinEngine(task: Task, choices: ToolChoice): Task {
  if (task.recording || task.engine) return task;
  const engine =
    task.type === "image"
      ? choices.image
      : task.type === "music"
        ? choices.music
        : task.type === "sfx"
          ? choices.sfx
          : undefined;
  return engine ? { ...task, engine } : task;
}

export function needsAce(
  task: Task,
  available?: { music: boolean; song: boolean },
) {
  if (task.type !== "music" || task.recording) return false;
  if (task.engine === "ace" && task.seconds < 10)
    throw Error(
      "ACE-Step needs at least 10 seconds. Increase the duration or choose Stable Audio.",
    );
  return (
    task.engine === "ace" ||
    (!task.engine &&
      task.seconds >= 10 &&
      !!available?.song &&
      !available.music)
  );
}
