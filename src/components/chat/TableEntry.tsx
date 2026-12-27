import { lazy, Suspense, useEffect, useState } from "react";
import type { Attachment } from "../../lib/types/chat";
import { BUTTON } from "../../lib/constants/styles";
const Review = lazy(() => import("./TableReview"));
export default function TableEntry({
  file,
  attach,
  busy,
}: {
  file: Attachment;
  attach: (copy: Attachment) => void;
  busy: boolean;
}) {
  const [active, open] = useState<Attachment>();
  useEffect(() => {
    if (active !== file || busy) open(undefined);
  }, [active, file, busy]);
  if (!/\.(csv|tsv)$/i.test(file.name) || file.documents || !file.text)
    return null;
  return (
    <>
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={busy}
        onClick={() => open(file)}
      >
        Explore table
      </button>
      {active === file && !busy && (
        <Suspense fallback={<span role="status">Reading table…</span>}>
          <Review attach={attach} file={file} close={() => open(undefined)} />
        </Suspense>
      )}
    </>
  );
}
