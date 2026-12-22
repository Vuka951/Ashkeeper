const key = (project?: string) =>
  "creation.recall." + (project ? "project." + project : "general");
export function recallEnabled(project?: string) {
  return localStorage.getItem(key(project)) === "yes";
}
export function setRecall(project: string | undefined, enabled: boolean) {
  if (enabled) localStorage.setItem(key(project), "yes");
  else localStorage.removeItem(key(project));
}
export function recallCreations(
  rows: [string, string, string][],
  question: string,
  budget: number,
) {
  const words = new Set(
    question.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [],
  );
  const generic = [
    "this",
    "that",
    "made",
    "about",
    "the",
    "with",
    "for",
    "what",
    "how",
    "remember",
    "last",
    "previous",
    "did",
    "was",
    "can",
    "you",
    "from",
    "and",
    "earlier",
  ];
  generic.forEach((t) => words.delete(t));
  const items = rows
    .map(([title, type, text], index) => {
      const label = type + " · " + text + " (chat " + title + ")";
      const terms = new Set(label.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu));
      return {
        label,
        index,
        hits: [...words].filter((t) => terms.has(t)).length,
      };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.index - b.index);
  return items.slice(0, 2).flatMap(({ label }) => {
    if (label.length + 4 > budget) return [];
    budget -= label.length + 4;
    return [label];
  });
}
