import { selectedChecks } from "./patchChecks";
import { strToU8, zipSync } from "fflate";
import type { FilePatch } from "./patchReview";
import { checkCopy, type SourceCopy } from "./patchCopy";

export function patchArchive(
  file: FilePatch,
  original: SourceCopy,
  parts: ReadonlySet<number>,
) {
  if (
    !parts.size ||
    [...parts].some((i) => !Number.isInteger(i) || !file.hunks[i])
  )
    throw Error("Choose sections first.");
  const revised = checkCopy(file, original, parts);
  const report = {
    source: file.name,
    lines: selectedChecks(file.hunks, parts),
    sections: [...parts].sort((a, b) => a - b).map((i) => i + 1),
    checked: "Context and removed lines at the given positions",
    executed: false,
    warnings: revised.warnings,
  };
  const zip = zipSync(
    {
      "revised.txt": strToU8(revised.text),
      "review.json": strToU8(JSON.stringify(report, null, 2)),
    },
    { level: 1 },
  );
  return new Blob([new Uint8Array(zip)], { type: "application/zip" });
}
