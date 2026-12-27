import { useState } from "react";
import { BUTTON, CHECKBOX } from "../../lib/constants/styles";
import {
  appendExcerpts,
  type Excerpts,
} from "../../lib/utils/conversationNotes";

export default function ConversationNotes({
  turns,
  summary,
  change,
}: {
  turns: Excerpts;
  summary: string;
  change: (text: string) => void;
}) {
  const [chosen, pick] = useState<number[]>([]);
  const [answers, include] = useState(false);
  const [last, remember] = useState<{ before: string; after: string }>();
  const preview = appendExcerpts(summary, turns, chosen, answers);
  if (!turns.length) return null;
  return (
    <details>
      <summary className="cursor-pointer">
        Keep excerpts in this conversation
      </summary>
      <p className="text-muted my-2">
        Select from the last seven eligible exchanges. Long messages show the
        last 439 characters. Review the summary before saving. No model is
        needed.
      </p>
      <div className="max-h-52 overflow-y-auto">
        {turns.map((turn) => (
          <label
            key={turn.index}
            className="block border-t border-line py-2 wrap-anywhere"
          >
            <input
              type="checkbox"
              className={CHECKBOX}
              checked={chosen.includes(turn.index)}
              onChange={(event) =>
                pick(
                  event.target.checked
                    ? [...chosen, turn.index]
                    : chosen.filter((id) => id !== turn.index),
                )
              }
            />{" "}
            {turn.user}
            {answers && (
              <span className="block text-muted">
                Assistant suggestion · {turn.assistant}
              </span>
            )}
          </label>
        ))}
      </div>
      <label className="block my-2">
        <input
          className={CHECKBOX}
          type="checkbox"
          checked={answers}
          onChange={(event) => include(event.target.checked)}
        />{" "}
        Include assistant suggestions
      </label>
      <p role="status">
        {preview.text.length} / 2000 summary characters
        {preview.text.length > 2000 ? " · Choose fewer excerpts." : ""}
      </p>
      <button
        type="button"
        className={BUTTON + " text-ember min-h-control"}
        disabled={!preview.ready}
        onClick={() => {
          remember({ before: summary, after: preview.text });
          change(preview.text);
          pick([]);
        }}
      >
        Append to summary
      </button>
      {last && summary === last.after && (
        <button
          type="button"
          className={BUTTON + " min-h-control"}
          onClick={() => {
            change(last.before);
            remember(undefined);
          }}
        >
          Undo appended excerpts
        </button>
      )}
    </details>
  );
}
