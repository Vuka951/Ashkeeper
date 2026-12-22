import {
  canvasPrompt,
  imageModels,
  presets,
  type ImageModel,
} from "../constants/canvas";
import type { Scene } from "../queries/useCanvas";
import type { Task } from "./plan";

export type Catalogue = {
  image: ImageModel[];
  music: boolean;
  sfx: boolean;
  song: boolean;
};

const styles = {
  illustration: "Fantasy illustration",
  photo: "Photo study",
  sprite: "Pixel art",
  token: "Tabletop tokens",
  portrait: "Character portraits",
  texture: "Material textures",
  landscape: "Landscape",
  overhead: "Overhead illustration",
} as const;

export type ImageOptions = {
  model?: ImageModel;
  style?: keyof typeof styles;
  frame?: "wide" | "tall" | "square";
  detail?: number;
  negative?: string;
  denoise?: number;
};

type Parameters = {
  image?: ImageOptions;
  seed?: number;
  tempo?: number;
  language?: string;
  key?: string;
};

function bounded(n: number | undefined, min: number, max: number) {
  return n !== undefined && Number.isInteger(n) && n >= min && n <= max;
}

// Only forward known parameters. The planner can never provide a path, model file, or pixel data.
export function mediaSettings(
  type: Task["type"],
  options: Parameters,
  prompt: string,
): Parameters {
  if (!["song", "music", "sfx", "image"].includes(type)) return {};
  const supplied = prompt.match(/\bseed\s*[:=]?\s*(\d+)\b/i)?.[1];
  const seed = supplied === undefined ? options.seed : Number(supplied);
  const settings: Parameters = {};
  if (bounded(seed, 0, 2147483647)) settings.seed = seed;
  if (type === "image" && options.image) {
    const { model, style, frame, detail, negative, denoise } = options.image;
    const image: ImageOptions = {};
    if (model === "turbo" || model === "dreamshaper") image.model = model;
    if (typeof style === "string" && Object.hasOwn(styles, style))
      image.style = style;
    if (frame === "square" || frame === "wide" || frame === "tall")
      image.frame = frame;
    if (bounded(detail, 1, 16)) image.detail = detail;
    if (bounded(denoise, 10, 95)) image.denoise = denoise;
    if (
      typeof negative === "string" &&
      negative.length <= 280 &&
      !/[<\0]/.test(negative)
    )
      image.negative = negative.trim();
    settings.image = image;
  }
  if (type === "song" || type === "music") {
    const tempo = Number(prompt.match(/\b(\d+)\s*bpm/i)?.[1]) || options.tempo;
    if (bounded(tempo, 40, 240)) settings.tempo = tempo;
    const key = prompt.match(/\b[A-G] (?:major|minor)\b/i)?.[0] ?? options.key;
    if (typeof key === "string" && /^[A-G] (major|minor)$/i.test(key))
      settings.key = key[0].toUpperCase() + key.slice(1).toLowerCase();
    if (
      type === "song" &&
      typeof options.language === "string" &&
      /^[a-z]{2}$/i.test(options.language)
    )
      settings.language = options.language.toLowerCase();
  }
  return settings;
}

export function imageScene(
  t: Task,
  description: string,
  seed: number,
  installed: ImageModel[],
): Scene {
  const { model, style, frame, detail, negative } = t.image ?? {};
  const preset =
    presets.find((p) => p.name === (style && styles[style])) ?? presets[0];
  const preferred = model ?? preset.model ?? "dreamshaper";
  const variant = installed.includes(preferred)
    ? preferred
    : installed.includes("dreamshaper")
      ? "dreamshaper"
      : installed[0];
  const selected = imageModels.find((m) => m.id === variant);
  if (!selected) throw Error("Install a Canvas image model first.");
  const size: [number, number] =
    frame === "wide" ? [768, 512] : frame === "tall" ? [512, 768] : [512, 512];
  return {
    description,
    prompt: canvasPrompt(description, preset),
    seed,
    variant,
    quick: false,
    preset: preset.name,
    model_name: selected.name,
    controls: {
      size,
      steps: detail,
      negative:
        negative ||
        (style === "overhead"
          ? "horizon, tilted perspective, isometric view"
          : undefined),
    },
  };
}
