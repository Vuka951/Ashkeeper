import type { Evidence } from "./codeEvidence";
import { unifiedDiff } from "./codeDiff";
import { strToU8, zipSync } from "fflate";
import type { Source } from "./codeSource";
import type { Edit } from "./codeEdits";
import { reviewEdits } from "./codeChecks";

// Keep model text and filenames out of archive paths. Export the revised copy
// as inert text, with machine-readable replacements for independent review.
export function codeBundle(file: Source, changes: Edit[], proof?: Evidence) {
  const checked = reviewEdits(file, changes);
  if (!checked.result) throw Error(checked.error);
  const { selected, text, checks, warnings } = checked.result;
  if (proof && proof.text !== text)
    throw Error("The verification report is stale.");
  const report = {
    verification: proof?.report,
    filename: file.name,
    edits: selected,
    checks,
    warnings,
    executed: false,
  };
  const zip = zipSync(
    {
      "revised.txt": strToU8((file.bom ? "\ufeff" : "") + text),
      "changes.diff": strToU8(unifiedDiff(file, selected)),
      "changes.json": strToU8(JSON.stringify(report, null, 2)),
    },
    { level: 1 },
  );
  return new Blob([new Uint8Array(zip)], { type: "application/zip" });
}
