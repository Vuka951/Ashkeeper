import CopySelection from "./CopySelection";
import { useState } from "react";
import { FolderOpen, ShieldCheck } from "lucide-react";
import { ACTION, BUTTON, FIELD } from "../../lib/constants/styles";
import type { ChatTools } from "../../lib/queries/useChatTools";
export default function ChatAccess({
  tools,
  busy,
}: {
  tools: ChatTools;
  busy: boolean;
}) {
  const { review, folder, automatic } = tools;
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
            className={FIELD + " mt-1"}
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
            className={FIELD + " mt-1"}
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
            {automatic ? "Save change" : "Review change"}
          </button>
        </div>
      </div>
    );
  if (!tools.active && !folder && !tools.disconnect.isError) return null;
  return (
    <div className="mb-2 rounded-xl border border-edge px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <FolderOpen size={16} className="text-ember" />
        <span className="min-w-0 flex-1 truncate" title={folder?.path}>
          {folder?.path ?? "Name a folder in chat or choose one when asked"}
        </span>
        {folder ? (
          <span className="text-ember">
            {automatic ? "Always allow" : "Manual"}
          </span>
        ) : (
          <select
            aria-label="File permissions"
            className={FIELD + " max-w-40"}
            disabled={busy}
            value={automatic ? "allow" : "ask"}
            onChange={(e) => tools.setAutomatic(e.target.value === "allow")}
          >
            <option value="ask">Manual</option>
            <option value="allow">Always allow</option>
          </select>
        )}
        <button
          disabled={busy}
          className={BUTTON + " text-muted hover:text-ink"}
          onClick={tools.clear}
        >
          {folder ? "Disconnect" : "Close"}
        </button>
      </div>
      <p className="mt-1 text-caption text-muted">
        <ShieldCheck size={14} className="mr-1 inline" />
        {automatic
          ? "Allow searches, new folders, note edits and copying here. The Keeper can move its own copies and see matching names."
          : "Review actions before they run. The local model can see matching names."}
      </p>
      {tools.disconnect.isError && (
        <p role="alert">
          Couldn’t disconnect. Quit Ashkeeper to close folder access.
        </p>
      )}
    </div>
  );
}
