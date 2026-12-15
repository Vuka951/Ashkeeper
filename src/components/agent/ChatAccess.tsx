import CopySelection from "./CopySelection";
import { useState } from "react";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { ChatTools } from "../../lib/queries/useChatTools";
export default function ChatAccess({ tools }: { tools: ChatTools }) {
  const { review } = tools;
  const [choice, setChoice] = useState(
    review?.files.length === 1 ? review.files[0] : "",
  );
  const [after, setAfter] = useState(review?.after ?? "");
  if (tools.copies)
    return <CopySelection {...tools.copies} choose={tools.chooseCopies} />;
  if (review)
    return (
      <div className="mb-3 space-y-3 rounded-xl border border-edge bg-raised p-4 text-sm">
        <label className="block">
          Choose the note
          <select
            className={LABELED_FIELD}
            value={choice}
            onChange={(e) => setChoice(e.target.value)}
          >
            <option value="" disabled>
              Choose a match
            </option>
            {review.files.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
        </label>
        {review.before && (
          <p className="wrap-anywhere whitespace-pre-wrap">
            Replace “{review.before}” with
          </p>
        )}
        <label className="block">
          {review.before ? "Replacement" : "Text to append"}
          <textarea
            autoFocus
            maxLength={500}
            className={LABELED_FIELD}
            value={after}
            onChange={(e) => setAfter(e.target.value)}
          />
        </label>
        <div className="flex items-center justify-end gap-4">
          <button className={BUTTON} onClick={() => tools.answer(null)}>
            Cancel
          </button>
          <button
            className={ACTION}
            disabled={!choice || !after.trim()}
            onClick={() => tools.answer({ file: choice, after })}
          >
            {review.allowed ? "Save change" : "Review change"}
          </button>
        </div>
      </div>
    );
  return tools.disconnect.isError ? (
    <p role="alert">
      Couldn’t disconnect. Quit Ashkeeper to close folder access.
    </p>
  ) : null;
}
