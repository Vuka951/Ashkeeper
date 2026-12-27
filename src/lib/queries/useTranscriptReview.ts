import { useCallback, useEffect, useRef, useState } from "react";
import {
  transcriptReview,
  type TranscriptReview,
} from "../utils/transcriptReview";

export function useTranscriptReview() {
  const pending = useRef<TranscriptReview | undefined>(undefined);
  const [review, show] = useState<TranscriptReview>();
  const discard = useCallback(() => pending.current?.discard(), []);
  useEffect(() => discard, [discard]);
  async function inspect(text: string) {
    discard();
    const next = transcriptReview(text);
    pending.current = next;
    show(next);
    const approved = await next.result;
    if (pending.current !== next) return;
    pending.current = undefined;
    show(undefined);
    return approved;
  }
  return { review, inspect, discard };
}
