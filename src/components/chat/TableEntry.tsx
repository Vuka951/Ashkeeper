import { lazy, Suspense, useState } from "react";
import type { Attachment } from "../../lib/types/chat";
import { BUTTON } from "../../lib/constants/styles";
const Review = lazy(() => import("./TableReview"));
export default function TableEntry({
  file,
  busy,
}: {
  file: Attachment;
  busy: boolean;
}) {
  const [active, open] = useState(false);
  if (!/\.(csv|tsv)$/i.test(file.name) || file.documents || !file.text)
    return null;
  return (
    <>
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={busy}
        onClick={() => open(true)}
      >
        Explore table
      </button>
      {active && !busy && (
        <Suspense fallback={<span role="status">Reading table…</span>}>
          <Review file={file} close={() => open(false)} />
        </Suspense>
      )}
    </>
  );
}
