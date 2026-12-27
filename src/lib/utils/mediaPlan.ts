import { canvasSize, validCanvasSize } from "./canvasSize";
import {
  canvasPrompt,
  imageModels,
  presets,
  type ImageModel,
} from "../constants/canvas";
import type { Scene } from "../queries/useCanvas";
import { imageChoices, type ImageInventory } from "./toolPreferences";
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
  // Derived from a selected source only. Never accepted by mediaSettings.
  sourceSize?: [number, number];
  sourceModel?: string;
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

// Keep trusted framing and style for single-source edits. Imported metadata
// is untrusted. Do not copy model paths, references, masks or raw controls.
export function editSettings(source: Scene, overrides: Parameters): Parameters {
  const size =
    source.controls?.size ??
    canvasSize(
      typeof source.checkpoint === "string" &&
        source.checkpoint.startsWith("sdxl-"),
      source.controls ?? {},
    );
  const frame: ImageOptions["frame"] =
    Array.isArray(size) &&
    size.length === 2 &&
    size.every((x) => Number.isFinite(x) && x > 0)
      ? size[0] === size[1]
        ? "square"
        : size[0] > size[1]
          ? "wide"
          : "tall"
      : undefined;
  const style = (Object.keys(styles) as (keyof typeof styles)[]).find(
    (k) => styles[k] === source.preset,
  );
  const defaults = mediaSettings(
    "image",
    {
      image: {
        frame,
        style,
        model: source.variant,
        detail: source.controls?.steps,
        negative: source.controls?.negative,
      },
    },
    "",
  );
  const image = { ...defaults.image, ...overrides.image };
  if (validCanvasSize(size) && image.frame === frame) image.sourceSize = size;
  if (
    typeof source.checkpoint === "string" &&
    /^sd(?:15|xl)-[\w-]{1,128}$/.test(source.checkpoint)
  )
    image.sourceModel = source.checkpoint;
  return { ...overrides, image };
}
// Bind single-image follow-ups to the selected picture. Preserve explicit
// continuity constraints even when the planner guessed a conflicting preset.
export function followupSettings(
  source: Scene,
  settings: Parameters,
  request: string,
) {
  const prior = editSettings(source, {}).image!;
  const image = { ...prior, ...settings.image };
  const keepStyle =
    /\b(?:same|original) (?:art )?(?:style|medium|look)\b|\bkeep (?:the |its )?(?:art )?style\b/i.test(
      request,
    );
  const keepLayout =
    /\b(?:same|original) (?:layout|composition|framing|perspective|view|angle)\b|\bkeep (?:the |its )?(?:layout|composition|framing|perspective|view|angle)\b/i.test(
      request,
    );
  const keepCast =
    /\b(?:same|original) (?:characters?|faces?|person|people|cast|hero|heroine)\b/i.test(
      request,
    );
  if (keepStyle) {
    image.style = prior.style;
    image.model = prior.model;
  }
  if (keepLayout) {
    image.frame = prior.frame;
    if (prior.style === "overhead") image.style = prior.style;
  }
  if (image.frame !== prior.frame) delete image.sourceSize;
  if (
    !keepStyle &&
    settings.image?.model &&
    settings.image.model !== prior.model
  )
    delete image.sourceModel;
  if (image.denoise === undefined && (keepCast || keepLayout))
    image.denoise = keepLayout ? 32 : 38;
  const sameSeed =
    /\b(?:same|original) seed\b|\bkeep (?:the |its )?seed\b/i.test(request);
  return {
    ...settings,
    ...(sameSeed &&
    settings.seed === undefined &&
    bounded(source.seed, 0, 2147483647)
      ? { seed: source.seed }
      : {}),
    image,
  };
}

export function imageScene(
  t: Task,
  description: string,
  seed: number,
  installed: ImageModel[],
  checkpoints: ImageInventory["checkpoints"] = [],
): Scene {
  const { model, style, frame, detail, negative } = t.image ?? {};
  const preset =
    presets.find((p) => p.name === (style && styles[style])) ?? presets[0];
  const choices = imageChoices({ installed, checkpoints });
  const pinned = choices.find((m) => m.id === t.engine);
  if (t.engine && !pinned)
    throw Error(
      "The chosen image model is missing. Choose Automatic or install it again.",
    );
  // Automatic mode prefers the lighter family when only custom models
  // are installed. Never change a pinned engine or enlarge an automatic job.
  const source = t.edit && !t.additionalImageIds?.length ? t.image : undefined;
  const original = choices.find((m) => m.id === source?.sourceModel);
  const custom =
    pinned ??
    original ??
    (!installed.length
      ? (choices.find((m) => m.id.startsWith("sd15-")) ?? choices[0])
      : undefined);
  const checkpoint =
    custom && custom.id !== "dreamshaper" && custom.id !== "turbo"
      ? custom
      : undefined;
  const preferred =
    pinned?.id === "dreamshaper" || pinned?.id === "turbo"
      ? pinned.id
      : (model ?? preset.model ?? "dreamshaper");
  const variant = checkpoint
    ? "dreamshaper"
    : installed.includes(preferred)
      ? preferred
      : installed.includes("dreamshaper")
        ? "dreamshaper"
        : installed[0];
  const selected = imageModels.find((m) => m.id === variant);
  if (!selected) throw Error("Install a Canvas image model first.");
  // A removed XL model must not silently turn a lightweight fallback
  // into a million-pixel job. Preserve the inherited aspect instead.
  const missingSource = !!source?.sourceModel && !original && !pinned;
  const size =
    !missingSource && validCanvasSize(source?.sourceSize)
      ? source.sourceSize
      : canvasSize(!!pinned?.id.startsWith("sdxl-"), {
          landscape: frame === "wide",
          portrait: frame === "tall",
        });
  return {
    description,
    prompt: canvasPrompt(description, preset),
    seed,
    variant,
    quick: false,
    preset: preset.name,
    model_name: checkpoint?.name ?? selected.name,
    checkpoint: checkpoint?.id,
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
