import type { Evidence } from "./codeEvidence";
import { start, record } from "./editHistory";
import type { Source } from "./codeSource";
import type { Edit } from "./codeEdits";

type Copy = {
  source: Source;
  number: number;
  previous?: { file: Source; edits: Edit[]; proof?: Evidence };
};
export const original = (source: Source) => start<Copy>({ source, number: 0 });
export type Copies = ReturnType<typeof original>;
export type Accept = (text: string, edits: Edit[], proof?: Evidence) => void;

// Never nest histories or retain entire model responses. Each export describes
// only the last step and contains the complete revised text.
export function revise(
  history: Copies,
  text: string,
  edits: Edit[],
  proof?: Evidence,
) {
  const file = history.present.source;
  return record<Copy>(
    history,
    {
      source: { ...file, text },
      number: history.present.number + 1,
      previous: { file, edits, proof },
    },
    undefined,
    Date.now(),
    4,
  );
}
