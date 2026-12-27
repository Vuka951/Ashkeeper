import { useMemo, useState } from "react";
import type { Memory } from "../../lib/queries/memory";
import { LABELED_FIELD } from "../../lib/constants/styles";
import { readProfile } from "../../lib/utils/inference";
import { contextAllowance } from "../../lib/utils/companion";
import { previewRecall } from "../../lib/utils/recallPreview";

export default function RecallPreview({
  notes,
  model,
  assistant,
  project,
  excluded,
  enabled,
}: {
  notes: Memory[];
  model: string;
  assistant?: string;
  project?: string;
  excluded?: number[];
  enabled: boolean;
}) {
  const [question, write] = useState("");
  const [open, show] = useState(false);
  const result = useMemo(() => {
    if (!open || !enabled) return;
    const profile = readProfile(model);
    const budget = contextAllowance(
      profile.runtime.context,
      profile.max_tokens,
      question + profile.instructions,
      false,
    );
    return previewRecall(
      notes,
      project,
      assistant,
      excluded ?? [],
      question,
      budget.memory,
    );
  }, [open, enabled, model, question, project, assistant, notes, excluded]);
  return (
    <details onToggle={(event) => show(event.currentTarget.open)}>
      <summary className="cursor-pointer">
        Preview memory for a question
      </summary>
      {!enabled ? (
        <p>Memory is off for this chat or assistant.</p>
      ) : (
        <>
          <label className="block my-2">
            Example question
            <input
              className={LABELED_FIELD}
              value={question}
              maxLength={600}
              onChange={(event) => write(event.target.value)}
            />
          </label>
          <p className="text-muted">
            Estimate for {assistant || "the Keeper"} using the current
            exclusions. Project instructions, attachments and routing may change
            the selection. Nothing is sent or saved.
          </p>
          {result && (
            <>
              <p role="status">
                {result.chosen.length} selected · {result.restricted} restricted
                · {result.excluded} excluded · {result.omitted} omitted by
                priority, space or overlap
              </p>
              {!!result.conflicts && (
                <p className="text-ember">
                  Possible conflicts · {result.conflicts}
                </p>
              )}
              <ul className="max-h-44 overflow-y-auto">
                {result.chosen.map((n) => (
                  <li
                    className="border-t border-line py-2 wrap-anywhere"
                    key={n.id}
                  >
                    {n.project ? "Project" : "Global"} · {n.text}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </details>
  );
}
