import { useState } from "react";
import { BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { Preferences } from "../../lib/queries/intelligence";

export const approaches = [
  {
    name: "Listen",
    length: "Brief",
    style:
      "Reflect what you heard in plain language. Ask one thoughtful question. Wait for a request before giving advice.",
  },
  {
    name: "Coach",
    length: "Balanced",
    style:
      "Clarify the goal, suggest one achievable next step and ask what might make it difficult. Leave the decision to me.",
  },
  {
    name: "Teach by asking",
    length: "Brief",
    style:
      "Ask one question at a time to check my understanding. Offer a small hint before giving a full solution unless I ask for it.",
  },
  {
    name: "Think through a choice",
    length: "Balanced",
    style:
      "Identify my priorities, compare viable options on the same criteria and explain the biggest uncertainty in your recommendation.",
  },
  {
    name: "Pair program",
    length: "Detailed",
    style:
      "Prefer a small focused change. Explain the assumption it relies on and a test that could disprove it. Say which checks remain unrun.",
  },
];
type Voice = Pick<Preferences, "style" | "length">;
export default function ConversationApproach({
  prefs,
  change,
}: {
  prefs: Preferences;
  change: (next: Preferences) => void;
}) {
  const [original, remember] = useState<Voice>();
  const active = approaches.find(
    (a) => a.style === prefs.style && a.length === prefs.length,
  );
  return (
    <details>
      <summary className="cursor-pointer">
        Choose how the Keeper responds
      </summary>
      <p className="text-muted my-2">
        Set a starting style and length for this conversation. Edit either field
        below before saving.
      </p>
      <label className="block">
        Conversation approach
        <select
          className={LABELED_FIELD}
          value={active?.name ?? ""}
          onChange={(event) => {
            const chosen = approaches.find(
              (a) => a.name === event.target.value,
            );
            if (!original)
              remember({ style: prefs.style, length: prefs.length });
            change({
              ...prefs,
              style: chosen?.style ?? "",
              length: chosen?.length ?? "",
            });
          }}
        >
          <option value="" disabled>
            Current settings
          </option>
          {approaches.map((a) => (
            <option key={a.name}>{a.name}</option>
          ))}
          <option value="reset">Model defaults</option>
        </select>
      </label>
      {active && <p className="my-2">{active.style}</p>}
      {original && (
        <button
          type="button"
          className={BUTTON + " text-ember min-h-control"}
          onClick={() => {
            change({ ...prefs, ...original });
            remember(undefined);
          }}
        >
          Restore previous style and length
        </button>
      )}
    </details>
  );
}
