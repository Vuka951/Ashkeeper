import { useState, useMemo } from "react";
import { BUTTON } from "../../lib/constants/styles";
import { numberedRows, parsePatch } from "../../lib/utils/patchReview";
import Sheet from "../shared/Sheet";

export default function PatchReview({
  source,
  close,
}: {
  source: string;
  close: () => void;
}) {
  const [changesOnly, toggle] = useState(false);
  const result = useMemo(() => {
    try {
      return { files: parsePatch(source) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [source]);
  return (
    <Sheet
      title="Review patch"
      description="Inspect unified text changes to existing files. Nothing is run or written."
      close={close}
      wide
    >
      {result.error && <p role="alert">{result.error}</p>}
      {result.files && (
        <button
          type="button"
          className={BUTTON + " min-h-control text-ember"}
          aria-pressed={changesOnly}
          onClick={() => toggle(!changesOnly)}
        >
          {changesOnly ? "Show context" : "Changes only"}
        </button>
      )}
      {result.files?.map((file) => (
        <details key={file.name} className="my-2 text-sm">
          <summary className="cursor-pointer break-all">
            {file.name} · +{file.ins} −{file.del}
          </summary>
          {file.hunks.map((part, index) => (
            <pre
              tabIndex={0}
              aria-label={
                "Section " + (index + 1) + " with old and new line numbers"
              }
              key={index}
              className="overflow-auto max-h-56 text-caption"
            >
              {numberedRows(part, changesOnly)}
            </pre>
          ))}
        </details>
      ))}
    </Sheet>
  );
}
