import { useMemo, useSyncExternalStore } from "react";
import type { Message } from "../../lib/types/chat";
import type { ReplyPreview } from "../../lib/utils/replyPreview";

const noStream = () => () => {};
const empty = () => "";

export function ContextEstimate({
  messages,
  draft,
  preview,
}: {
  messages: Message[];
  draft: number;
  preview?: ReplyPreview;
}) {
  const count = useMemo(
    () => messages.reduce((n, m) => n + m.content.length, 0),
    [messages],
  );
  const text = useSyncExternalStore(
    preview?.subscribe ?? noStream,
    preview?.getSnapshot ?? empty,
  );
  const additional = preview
    ? text.length - (messages.at(-1)?.content.length ?? 0)
    : 0;
  return <>{Math.ceil((count + additional + draft) / 3.25)}</>;
}
