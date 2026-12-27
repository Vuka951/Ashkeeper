import { useState } from "react";
import type { TranscriptReview } from "../../lib/utils/transcriptReview";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";

export default function TranscriptEditor({
  review,
  action,
}: {
  review: TranscriptReview;
  action: string;
}) {
  const [draft, type] = useState(review.text);
  return (
    <div className="space-y-3 text-sm">
      <label className="block">
        Transcript
        <textarea
          autoFocus
          value={draft}
          className={LABELED_FIELD}
          onChange={(event) => type(event.target.value)}
        />
      </label>
      <div className="flex items-center flex-wrap gap-3">
        <button
          type="button"
          className={ACTION}
          disabled={!draft.trim()}
          onClick={() => review.accept(draft)}
        >
          {action}
        </button>
        <button
          type="button"
          className={BUTTON + " text-ember min-h-control"}
          disabled={draft === review.text}
          onClick={() => type(review.text)}
        >
          Restore original
        </button>
        <button
          type="button"
          className={BUTTON + " min-h-control"}
          onClick={review.discard}
        >
          Discard transcript
        </button>
      </div>
    </div>
  );
}
