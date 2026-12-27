import type { Criterion } from "./codeCriteria";
import type { Inspection } from "./codeInspection";

// Keep the association with the exact revision in memory. Counts travel with
// the copy while local requirements, model responses and references stay out.
export function evidence(
  text: string,
  items: Criterion[],
  previous: Criterion[],
  inspection?: Inspection,
) {
  if (inspection?.issue || items.some((item) => item.error))
    throw Error("Resolve failed checks before export.");
  return {
    text,
    report: {
      syntax: inspection ? "Babel parsed the revision" : undefined,
      moduleNotes: inspection?.notes,
      acceptanceChecksPassed: items.length,
      previouslyFailing: items.filter((_, i) => previous[i]?.error).length,
      typeChecked: false,
      executed: false,
    },
  };
}
export type Evidence = ReturnType<typeof evidence>;
