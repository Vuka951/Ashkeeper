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
  const recent = /\b(?:last|latest|most recent|previous|earlier)\b/i.test(
    question,
  );
  const families: Record<string, string[]> = {
    image: [
      "picture",
      "portrait",
      "illustration",
      "photo",
      "drawing",
      "artwork",
      "image",
    ],
    map: ["map", "layout", "floorplan"],
    music: ["music", "song", "score", "soundtrack", "melody"],
    sfx: ["sound", "effect", "ambience", "sfx"],
  };
  const filter = Object.keys(families).filter((k) =>
    families[k].some((word) => words.has(word)),
  );
  const seen = new Set<string>();
  const items = rows
    .flatMap(([title, type, text], index) => {
      if (!text.trim()) return [];
      const key = type + "\n" + text.trim().toLowerCase();
      if (seen.has(key)) return [];
      seen.add(key);
      const label = type + " · " + text + " (chat " + title + ")";
      const terms = new Set(
        (text + " " + title).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu),
      );
      const same = filter.includes(type);
      const hits = [...words].filter((t) => terms.has(t)).length;
      if (!hits && !(recent && same)) return [];
      if (recent && filter.length && !same) return [];
      return [{ label, index, hits: hits * 2 + Number(same) }];
    })
    .sort((a, b) => b.hits - a.hits || a.index - b.index);
  return items
    .flatMap(({ label }) => {
      if (label.length + 4 > budget) return [];
      budget -= label.length + 4;
      return [label];
    })
    .slice(0, recent && filter.length === 1 ? 1 : 2);
}
