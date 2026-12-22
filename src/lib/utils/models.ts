export function label(name: string) {
  return name.replace(/^Qwen3\.5-/i, "Qwen 3.5 ").replace(/-Q\d_[A-Z_]+$/i, "");
}
export function size(bytes: number) {
  if (bytes < 100_000_000) return (bytes / 1e6).toFixed(1) + " MB";
  return (bytes / 1e9).toFixed(2) + " GB";
}

/** Prefer a small planner and allow more room for prose on known local instruct models. */
export function chooseRoleModel(
  models: import("../types/chat").Model[],
  role: string,
  ram?: number,
) {
  if (!ram) return;
  const candidates = models
    .filter(
      (m) =>
        /qwen|instruct|gemma|llama/i.test(m.name) &&
        !/embed|vision|coder|rerank|base\b/i.test(m.name) &&
        m.size >= 1e9 &&
        m.size <= Math.min(ram * (ram <= 8 * 2 ** 30 ? 0.29 : 0.32), 7e9),
    )
    .sort((a, b) => a.size - b.size);
  return role === "planner" ? candidates[0] : candidates.at(-1);
}

export function specialistModel(
  models: import("../types/chat").Model[],
  specialist?: string,
  ram?: number,
) {
  if (!ram || !specialist) return;
  if (specialist === "Developer")
    return models
      .filter(
        (m) =>
          /coder|codegemma|codellama/i.test(m.name) &&
          !/(embed|rerank|base\b)/i.test(m.name) &&
          m.size <= Math.min(ram * (ram <= 8 * 2 ** 30 ? 0.29 : 0.32), 7e9),
      )
      .sort((a, b) => b.size - a.size)[0];
  if (
    [
      "Author",
      "Composer",
      "Artist",
      "Cartographer",
      "Dungeon Master",
      "Researcher",
    ].includes(specialist)
  )
    return chooseRoleModel(models, "writer", ram);
}
