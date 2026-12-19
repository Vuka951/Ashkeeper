import {
  quickDownloads,
  installedModel,
  type Variant,
} from "../constants/downloads";
import { imageModels } from "../constants/canvas";
import type { Model } from "../types/chat";
export type Goal =
  "chat" | "code" | "books" | "vision" | "voice" | "art" | "music" | "sfx";
export type Inventory = {
  device: {
    ram: number;
    cpu: string;
    os: string;
    arch: string;
    free: number | null;
    python: boolean;
    package: number | null;
  };
  models: Model[];
  ready: boolean;
  books: { installed: boolean };
  canvas: { ready: boolean; installed: string[] };
  voice: {
    model: boolean;
    whisper: boolean;
    playback: boolean;
    kokoro: boolean;
  };
  studio: {
    supported: boolean;
    runtime: boolean;
    music: number;
    sfx: number;
    shared: number;
  };
  vision: Record<string, { installed: boolean; bytes: number } | null>;
};
export type Step = {
  id:
    | Variant
    | "vision"
    | "encoder"
    | "python"
    | "whisper"
    | "kokoro"
    | "dreamshaper"
    | "turbo"
    | "music"
    | "sfx";
  name: string;
  bytes: number;
  installed: boolean;
};
export const formatBytes = (n: number) =>
  n >= 1e9 ? (n / 1e9).toFixed(2) + " GB" : Math.ceil(n / 1e6) + " MB";
export function unavailable(s: Inventory, goal: Goal) {
  if (goal === "music" || goal === "sfx")
    return !s.studio.supported
      ? "Requires an Apple silicon Mac"
      : !s.studio.runtime && !s.device.package && !s.device.python
        ? "Studio runtime unavailable"
        : "";
  if (goal === "art")
    return s.canvas.ready ? "" : "Requires the bundled image engine";
  if (!s.ready) return "Requires the bundled chat engine";
  if (goal === "voice" && !s.voice.whisper)
    return "Requires the bundled speech engine";
  if (
    goal === "voice" &&
    !s.voice.playback &&
    !s.device.package &&
    !s.device.python
  )
    return "Requires a local playback engine";
  return "";
}
export function recommend(s: Inventory, goals: Goal[]) {
  const has = (g: Goal) => goals.includes(g) && !unavailable(s, g);
  const ram = Math.round(s.device.ram / 2 ** 30);
  const steps: Step[] = [];
  const add = (
    id: Step["id"],
    name: string,
    bytes: number,
    installed = false,
  ) => steps.push({ id, name, bytes, installed });
  const needsChat =
    has("chat") || has("code") || has("books") || has("vision") || has("voice");
  const high =
    ram >= 12 || (ram >= 8 && has("code") && !has("vision") && !has("voice"));
  const preferred = quickDownloads[high ? 1 : 0];
  const existing = (variant: Variant) => {
    const m = installedModel(s.models, variant);
    return m && (!has("vision") || s.vision[m.id]) ? m : undefined;
  };
  const chosen = existing(preferred.variant) ?? existing(high ? "2B" : "4B");
  const model = chosen
    ? quickDownloads.find(
        (q) => installedModel(s.models, q.variant)?.id === chosen.id,
      )!
    : preferred;
  const voicePack =
    has("voice") &&
    (s.voice.kokoro ||
      ((ram >= 8 || !s.voice.playback) &&
        !!(s.device.package || s.device.python)));
  const audio = has("music") || has("sfx");
  const extras = (voicePack && !s.voice.kokoro) || (audio && !s.studio.runtime);
  if (needsChat) {
    add(model.variant, model.name, model.bytes, !!chosen);
    if (has("vision")) {
      const v = chosen && s.vision[chosen.id];
      add(
        "vision",
        "Vision for " + model.variant,
        v?.bytes ?? (model.variant === "2B" ? 668227264 : 672423616),
        v?.installed,
      );
    }
  }
  if (has("books"))
    add("encoder", "Qwen3 Embedding 0.6B", 639150592, s.books.installed);
  if (has("voice")) add("whisper", "Whisper Base", 147951465, s.voice.model);
  if (has("art")) {
    const m =
      imageModels.find((m) => s.canvas.installed.includes(m.id)) ??
      imageModels[0];
    add(m.id, m.name, m.bytes, s.canvas.installed.includes(m.id));
  }
  if (extras && !s.device.python)
    add("python", "Private Python 3.12", s.device.package!);
  if (voicePack)
    add("kokoro", "Kokoro · Emma and Michael", 349886476, s.voice.kokoro);
  for (const kind of ["music", "sfx"] as const) {
    if (!has(kind)) continue;
    const bytes =
      s.studio[kind] - (kind === "sfx" && has("music") ? s.studio.shared : 0);
    add(
      kind,
      kind === "music" ? "Stable Audio · Music" : "Stable Audio · Effects",
      Math.max(bytes, 0),
      s.studio.runtime && s.studio[kind] === 0,
    );
  }
  const missing = steps.filter((t) => !t.installed);
  const total = missing.reduce((n, t) => n + t.bytes, 0);
  const space =
    total + (extras ? 1_500_000_000 : missing.length ? 150_000_000 : 0);
  const reason = needsChat
    ? chosen
      ? "Reusing your installed chat model."
      : high
        ? has("code")
          ? "4B gives more detail for code and debugging."
          : "4B uses the extra memory for more detailed answers."
        : "2B leaves more memory for other apps and tools."
    : "";
  return {
    steps,
    missing,
    total,
    space,
    extras,
    reason,
    chosen: needsChat ? chosen?.id : undefined,
    tooLarge: s.device.free !== null && space > s.device.free,
    voicePack,
  };
}
