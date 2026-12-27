import { forAssistant, resolveNotes, type Memory } from "../queries/memory";

export function previewRecall(
  notes: Memory[],
  project: string | undefined,
  assistant: string | undefined,
  excluded: number[],
  question: string,
  budget: number,
) {
  const now = Date.now() / 1000;
  const current = notes.filter(
    (n) =>
      (n.project === null || n.project === project) &&
      (n.expires == null || n.expires > now),
  );
  const allowed = current.filter((n) => forAssistant(n, assistant));
  const blocked = new Set(excluded);
  const eligible = allowed.filter((n) => !blocked.has(n.id));
  const { chosen, pairs } = resolveNotes(eligible, project, question, budget);
  return {
    chosen,
    conflicts: pairs.length,
    restricted: current.length - allowed.length,
    excluded: allowed.length - eligible.length,
    omitted: eligible.length - chosen.length,
  };
}
