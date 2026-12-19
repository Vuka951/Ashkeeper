import { readiness, recommend, type Inventory } from "./setup";
import { label as modelLabel } from "./models";
export const checks = [
  ["chat", "Chat"],
  ["search", "Library search"],
  ["vision", "Image understanding"],
  ["ocr", "Text recognition"],
  ["dictation", "Dictation"],
  ["art", "Canvas"],
  ["music", "Studio music"],
  ["sfx", "Studio effects"],
] as const;
export const sound = [
  ["mic", "Microphone"],
  ["voice", "Hands-free chat"],
  ["playback", "Voice playback"],
] as const;
export type Example = (typeof checks)[number][0];
export type Key = Example | (typeof sound)[number][0];
export type Result = {
  state: "Passed" | "Failed";
  detail: string;
  time: number;
  configuration: string;
};
export type History = Partial<Record<Key, Result>>;
const prefix = "offline.last.v1.";
export function loadResults(): History {
  const history: History = {};
  for (const [key] of [...checks, ...sound]) {
    try {
      const row = JSON.parse(localStorage.getItem(prefix + key) ?? "null");
      if (
        row &&
        (row.state === "Passed" || row.state === "Failed") &&
        typeof row.detail === "string" &&
        typeof row.configuration === "string" &&
        Number.isFinite(row.time) &&
        row.time > 0 &&
        row.time <= 8640000000000000
      )
        history[key] = row;
    } catch {
      /* Ignore an unreadable record without discarding other results. */
    }
  }
  return history;
}
export function saveResult(key: Key, row: Result) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(row));
    return true;
  } catch {
    return false;
  }
}
export function testPlan(s: Inventory, key: Key, access: string) {
  const chat =
    s.models.find((m) => m.id === localStorage.getItem("model")) ?? s.models[0];
  const vision =
    key === "vision" ? recommend(s, ["vision"], true).chosen : undefined;
  const model =
    key === "chat" || key === "voice"
      ? chat
      : key === "vision"
        ? chat && s.vision[chat.id]?.installed
          ? chat
          : s.models.find((m) => m.id === vision)
        : undefined;
  const checkpoint = s.canvas.checkpoints?.[0]?.id;
  const variant =
    key === "art"
      ? checkpoint
        ? "dreamshaper"
        : recommend(s, ["art"], true).steps[0]?.id
      : undefined;
  const check =
    key === "mic"
      ? { ready: true, detail: "" }
      : key === "playback"
        ? { ready: s.voice.playback, detail: "No local voice available." }
        : readiness(s, key);
  const source = model
    ? modelLabel(model.name)
    : key === "art" && check.ready
      ? check.detail
      : "";
  const speaker = localStorage.getItem("voice.speaker") || null;
  const speed = Number(localStorage.getItem("voice.speed")) || 180;
  const configuration = JSON.stringify([
    model?.id,
    model?.size,
    variant,
    key === "art" ? checkpoint : null,
    key === "playback" || key === "voice" ? [speaker, speed] : null,
    key === "mic" || key === "voice" ? access : null,
  ]);
  const task =
    key === "art"
      ? { id: key, variant, checkpoint }
      : { id: key, model: model?.id };
  return { ...check, task, source, configuration, speaker, speed };
}
