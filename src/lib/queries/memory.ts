import { invoke } from "@tauri-apps/api/core";
export type Memory = {
  tag?: string;
  expires?: number;
  id: number;
  project: string | null;
  text: string;
};
export function memories(project?: string) {
  return invoke<Memory[]>("memories", { project: project ?? null });
}
export function memoryContext(items: Memory[], project?: string) {
  const rank = (m: Memory) =>
    m.tag?.startsWith("High · ") ? 0 : m.tag?.startsWith("Low · ") ? 2 : 1;
  items = items.slice().sort((a, b) => rank(a) - rank(b));
  const global = items.filter((m) => m.project === null).map((m) => m.text);
  const local = project
    ? items.filter((m) => m.project === project).map((m) => m.text)
    : [];
  if (!global.length && !local.length) return "";
  return (
    "\nSaved preferences and background. Use only when relevant. The current request takes priority. Project notes take precedence over global notes. When asked to recall facts, check each detail against the notes and conversation. For each missing fact answer unknown. Never guess a name or imply you remember something absent.\n" +
    (global.length ? "Global: " + global.join("\n") + "\n" : "") +
    (local.length
      ? "Project: " + local.join("\n")
      : "No project notes. If a requested fact is absent, reply unknown, even if a plausible answer comes to mind.")
  );
}

// Category restrictions apply when selecting notes for a new prompt.
export function forAssistant(m: Memory, name?: string) {
  const tag = m.tag?.replace(/^(High|Low) · /, "").trim();
  return (
    !tag?.startsWith("@only ") ||
    (!!name && tag.slice(6).trim().toLowerCase() === name.trim().toLowerCase())
  );
}
