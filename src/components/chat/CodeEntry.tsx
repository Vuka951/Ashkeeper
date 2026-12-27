import { type Ref, useEffect, lazy, Suspense, useMemo, useState } from "react";
import { FileCode2 } from "lucide-react";
import { BUTTON } from "../../lib/constants/styles";
import type { Attachment } from "../../lib/types/chat";
import { isSource } from "../../lib/utils/codeSource";
const CodeWorkshop = lazy(() => import("./CodeWorkshop"));
export default function CodeEntry({
  file,
  button,
  model,
  question,
  busy,
}: {
  button: Ref<HTMLButtonElement>;
  file: Attachment;
  model?: string;
  question: string;
  busy: boolean;
}) {
  const files = useMemo(
    () => (file.documents ?? [file]).filter(isSource),
    [file],
  );
  const [active, open] = useState<Attachment>();
  useEffect(() => {
    if (busy || active !== file) open(undefined);
  }, [busy, active, file]);
  if (!files.length) return null;
  return (
    <>
      <button
        ref={button}
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={busy}
        onClick={() => open(file)}
      >
        <FileCode2 size={16} /> Code workshop
      </button>
      {active === file && !busy && (
        <Suspense fallback={<span role="status">Opening…</span>}>
          <CodeWorkshop
            files={files}
            model={model}
            initialGoal={question.trim()}
            close={() => open(undefined)}
          />
        </Suspense>
      )}
    </>
  );
}
