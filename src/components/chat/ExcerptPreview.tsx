import { useEffect, useMemo, useState } from "react";
import type { Attachment } from "../../lib/types/chat";
import { attachmentText } from "../../lib/utils/files";

// Do not scan large documents on each keystroke or each streamed token.
// Never show the previous query's excerpts while waiting for the new scan.
export default function ExcerptPreview({
  file,
  question,
}: {
  file: Attachment;
  question: string;
}) {
  const [ready, setReady] = useState(question);
  useEffect(() => {
    if (ready === question) return;
    const timer = setTimeout(() => setReady(question), 180);
    return () => clearTimeout(timer);
  }, [question, ready]);
  const preview = useMemo(() => attachmentText(file, ready), [file, ready]);
  return ready === question ? (
    <p className="my-2 max-h-36 overflow-auto whitespace-pre-wrap wrap-anywhere">
      {preview}
    </p>
  ) : (
    <p aria-busy="true">Updating excerpts…</p>
  );
}
