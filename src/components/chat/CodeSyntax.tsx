import { useState, useEffect } from "react";
import { BUTTON } from "../../lib/constants/styles";
import type { Source } from "../../lib/utils/codeSource";
import type {
  Inspection,
  InspectionRequest,
} from "../../lib/utils/codeInspection";

export const hasParser = (file: Source) => /\.[cm]?[jt]sx?$/i.test(file.name);

// Dispose of the parser after one use. Ignore late replies from a previous
// working copy, even while the next effect hasn't started yet.
export function useInspection(file: InspectionRequest | undefined) {
  const [last, record] = useState<{
    file: Source;
    result: Inspection | null;
  }>();
  useEffect(() => {
    if (!file) return;
    let worker: Worker | undefined;
    let closed = false;
    const finish = (result: Inspection | null) => {
      if (!closed) record({ file, result });
      close();
    };
    const close = () => {
      closed = true;
      worker?.terminate();
      clearTimeout(limit);
      clearTimeout(timer);
    };
    const limit = setTimeout(() => finish(null), 5000);
    const timer = setTimeout(() => {
      try {
        worker = new Worker(
          new URL("../../lib/utils/codeInspection.worker.ts", import.meta.url),
          { type: "module" },
        );
        worker.onmessage = (event) => finish(event.data);
        worker.onerror = worker.onmessageerror = () => finish(null);
        worker.postMessage(file);
      } catch {
        finish(null);
      }
    }, 250);
    return close;
  }, [file]);
  return last && last.file === file ? last.result : undefined;
}

export default function CodeSyntax({ file }: { file: Source }) {
  const [chosen, request] = useState<{ file: Source; job: Source }>();
  const result = useInspection(chosen?.file === file ? chosen.job : undefined);
  if (!hasParser(file)) return null;
  if (chosen?.file !== file || result === null)
    return (
      <div>
        {result === null && <p role="alert">Syntax check unavailable.</p>}
        <button
          type="button"
          className={BUTTON + " text-ember min-h-control"}
          onClick={() => request({ file, job: { ...file } })}
        >
          Check source syntax
        </button>
      </div>
    );
  return (
    <p role="status">
      {!result
        ? "Reading source syntax…"
        : (result.issue ??
          "Babel parsed the source. Types and behavior are unchecked.")}
    </p>
  );
}
