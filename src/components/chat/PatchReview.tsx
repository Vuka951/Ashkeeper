import type { Attachment } from "../../lib/types/chat";
import PatchCopy from "./PatchCopy";
import { patchWarnings, visibleCharacters } from "../../lib/utils/patchChecks";
import { useState, useMemo } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { numberedRows, parsePatch } from "../../lib/utils/patchReview";
import Sheet from "../shared/Sheet";

export default function PatchReview({
  attach,
  source,
  close,
}: {
  attach: (copy: Attachment) => void;
  source: string;
  close: () => void;
}) {
  const [index, choose] = useState(0);
  const [changesOnly, toggle] = useState(false);
  const result = useMemo(() => {
    try {
      return { files: parsePatch(source) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [source]);
  const file = result.files?.[index];
  return (
    <Sheet
      title="Review patch"
      description="Inspect unified text changes to existing files. Nothing is run or written."
      close={close}
      wide
    >
      {result.error && <p role="alert">{result.error}</p>}
      {result.files && result.files.length > 1 && (
        <label className="block text-sm">
          File to review · switching forgets the checked original
          <select
            className={LABELED_FIELD}
            value={index}
            onChange={(event) => choose(Number(event.target.value))}
          >
            {result.files.map((entry, i) => (
              <option value={i} key={entry.name}>
                {entry.name} · +{entry.ins} −{entry.del}
              </option>
            ))}
          </select>
        </label>
      )}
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
      {file && (
        <section key={file.name} className="my-2 text-sm">
          <h3 className="break-all">
            {file.name} · +{file.ins} −{file.del}
          </h3>
          <p>Revised copies use the original file’s line endings.</p>
          <PatchCopy attach={attach} file={file} />
          {file.hunks.map((part, index) => (
            <div key={index}>
              <h4 className="mt-3 font-medium">
                Section {index + 1} · line {part.from}
              </h4>
              {patchWarnings(part).map((warning) => (
                <p key={warning} className="text-ember">
                  {warning}
                </p>
              ))}
              {(part.oldBare || part.newBare) && (
                <p className="text-muted">
                  No final newline in{" "}
                  {part.oldBare && part.newBare
                    ? "either version"
                    : part.oldBare
                      ? "the original"
                      : "the replacement"}
                  .
                </p>
              )}
              <pre
                tabIndex={0}
                aria-label={
                  "Section " + (index + 1) + " with old and new line numbers"
                }
                className="overflow-auto max-h-56 text-caption"
              >
                {visibleCharacters(numberedRows(part, changesOnly))}
              </pre>
            </div>
          ))}
        </section>
      )}
    </Sheet>
  );
}
