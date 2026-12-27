import { start, record } from "./editHistory";
import type { Source } from "./codeSource";
import type { Edit } from "./codeEdits";

type Copy = {
  source: Source;
  number: number;
  previous?: { file: Source; edits: Edit[] };
};
export const original = (source: Source) => start<Copy>({ source, number: 0 });
export type Copies = ReturnType<typeof original>;
export type Accept = (text: string, edits: Edit[]) => void;

// Never nest histories or retain entire model responses. Each export describes
// only the last step and contains the complete revised text.
export function revise(history: Copies, text: string, edits: Edit[]) {
  const file = history.present.source;
  return record<Copy>(
    history,
    {
      source: { ...file, text },
      number: history.present.number + 1,
      previous: { file, edits },
    },
    undefined,
    Date.now(),
    4,
  );
}
