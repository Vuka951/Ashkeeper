import type { Attachment } from "../../lib/types/chat";
import { selectedChecks, visibleCharacters } from "../../lib/utils/patchChecks";
import PatchSave from "./PatchSave";
import { useRef, useState, useMemo } from "react";
import type { FilePatch } from "../../lib/utils/patchReview";
import {
  reviewedSource,
  checkCopy,
  readOriginal,
  type SourceCopy,
} from "../../lib/utils/patchCopy";
import { BUTTON, CHECKBOX } from "../../lib/constants/styles";

export default function PatchCopy({
  attach,
  file,
}: {
  attach: (copy: Attachment) => void;
  file: FilePatch;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [message, report] = useState("");
  const [reading, load] = useState(false);
  const [base, setBase] = useState<SourceCopy>();
  const [parts, select] = useState<Set<number>>(new Set());
  const preview = useMemo(() => {
    if (!base || !parts.size) return;
    try {
      const revised = checkCopy(file, base, parts);
      return { ...revised, draft: reviewedSource(file, revised.text) };
    } catch (error) {
      return { error: String(error) };
    }
  }, [file, base, parts]);
  const counts = selectedChecks(file.hunks, parts);
  async function check(original: File) {
    load(true);
    setBase(undefined);
    report("");
    try {
      const copy = await readOriginal(original);
      checkCopy(file, copy);
      setBase(copy);
      select(new Set(file.hunks.map((_, i) => i)));
      report(
        "All original lines in the patch match. Other lines were not checked.",
      );
    } catch (error) {
      report(String(error));
    } finally {
      load(false);
    }
  }
  return (
    <div>
      <input
        aria-label={"Choose original for " + file.name}
        hidden
        type="file"
        ref={input}
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (f) void check(f);
        }}
      />
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={reading}
        onClick={() => input.current?.click()}
      >
        {reading ? "Checking…" : "Check against original"}
      </button>
      {message && <p role="status">{message}</p>}
      {base && (
        <>
          <fieldset>
            <legend>Select sections for a local copy</legend>
            <div className="flex flex-wrap gap-x-3">
              {file.hunks.map((part, index) => (
                <label
                  className="flex min-h-control items-center gap-2"
                  key={index}
                >
                  <input
                    type="checkbox"
                    className={CHECKBOX}
                    checked={parts.has(index)}
                    onChange={(event) => {
                      const next = new Set(parts);
                      if (event.target.checked) next.add(index);
                      else next.delete(index);
                      select(next);
                    }}
                  />
                  Section {index + 1} · line {part.from}
                </label>
              ))}
            </div>
          </fieldset>
          <p role="status">
            {parts.size
              ? "Selected changes · " +
                counts.inserted +
                " added · " +
                counts.deleted +
                " removed · " +
                counts.context +
                " context lines"
              : "Select at least one section to save a copy."}
          </p>
          {preview && !("error" in preview) && (
            <>
              {preview.warnings.map((warning) => (
                <p key={warning} className="text-ember">
                  {warning}
                </p>
              ))}
              {!preview.draft && (
                <p>
                  Workshop handoff needs a supported source with no hidden
                  controls, up to 240,000 characters and 12,000 lines.
                </p>
              )}
              <PatchSave file={file} base={base} parts={parts} />
            </>
          )}
          {preview &&
            ("error" in preview ? (
              <p role="alert">{preview.error}</p>
            ) : (
              <details>
                <summary className="cursor-pointer">
                  Preview revised copy · {parts.size} selected
                </summary>
                <pre tabIndex={0} className="max-h-60 overflow-auto">
                  {visibleCharacters(
                    preview.text.replaceAll("\r\n", "\n").slice(0, 60000),
                  )}
                  {preview.text.length > 60000 &&
                    "\n… Showing up to 60,000 characters."}
                </pre>
              </details>
            ))}
          {preview && "draft" in preview && preview.draft && (
            <button
              className={BUTTON + " text-ember min-h-control"}
              type="button"
              onClick={() => {
                if (preview.draft) attach(preview.draft);
              }}
            >
              Replace patch attachment with revised source
            </button>
          )}
          <button
            type="button"
            className={BUTTON + " text-ember min-h-control"}
            onClick={() => {
              setBase(undefined);
              report("");
            }}
          >
            Forget original
          </button>
        </>
      )}
    </div>
  );
}
