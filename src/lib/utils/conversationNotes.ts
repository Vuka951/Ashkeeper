import type { eligibleTurns } from "../queries/intelligence";
export type Excerpts = ReturnType<typeof eligibleTurns>;

export function appendExcerpts(
  previous: string,
  turns: Excerpts,
  selected: number[],
  answers: boolean,
) {
  const rows = turns
    .filter((turn) => selected.includes(turn.index))
    .map((turn) => {
      const user = "User · " + turn.user;
      return answers
        ? user + "\nAssistant suggestion · " + turn.assistant
        : user;
    });
  const text = [previous, ...rows].filter(Boolean).join("\n");
  return { text, ready: rows.length > 0 && text.length <= 2000 };
}
