import { memoryAudience, memoryReview, type Memory } from "../queries/memory";

export function reviewedMemory(
  notes: Memory[],
  project: string | null,
  input: string,
  assistant: string | undefined,
  days: number,
) {
  const tag =
    assistant === undefined ? "Reviewed" : "@only " + assistant.trim();
  const text = input.trim();
  const audience = memoryAudience({ tag });
  const matches = memoryReview({ id: -1, text, project, tag }, notes);
  const duplicate = matches.some(
    ({ kind, note }) =>
      kind === "Duplicate" &&
      note.project === project &&
      memoryAudience(note) === audience,
  );
  const length = Array.from(
    [
      ...notes.filter((n) => n.project === project).map((n) => n.text),
      text,
    ].join("\n"),
  ).length;
  let error = "";
  if (!text || text.includes("\0")) error = "Write a memory first.";
  else if (audience === null || Array.from(tag).length > 40)
    error = "This assistant name cannot be used for a restricted memory.";
  else if (duplicate) error = "Already saved in this scope.";
  else if (length > 800) error = "Shorten this note to fit the selected set.";
  else if (![0, 1, 7, 30, 90].includes(days))
    error = "Choose a supported expiry.";
  return {
    matches,
    length,
    error,
    request: { project, id: null, text, tag, days },
  };
}
