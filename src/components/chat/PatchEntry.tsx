import { lazy, Suspense, useEffect, useState } from "react";
import { BUTTON } from "../../lib/constants/styles";
import type { Attachment } from "../../lib/types/chat";
const Review = lazy(() => import("./PatchReview"));
export default function PatchEntry({
  attach,
  file,
  busy,
}: {
  attach: (copy: Attachment) => void;
  file: Attachment;
  busy: boolean;
}) {
  const [active, open] = useState<Attachment>();
  useEffect(() => {
    if (busy || active !== file) open(undefined);
  }, [active, file, busy]);
  if (!/\.(?:diff|patch)$/i.test(file.name) || !file.text || file.documents)
    return null;
  return (
    <>
      <button
        className={BUTTON + " text-ember min-h-control"}
        type="button"
        disabled={busy}
        onClick={() => open(file)}
      >
        Review patch
      </button>
      {active === file && !busy && (
        <Suspense fallback={<span role="status">Opening…</span>}>
          <Review
            attach={attach}
            source={file.text}
            close={() => open(undefined)}
          />
        </Suspense>
      )}
    </>
  );
}
