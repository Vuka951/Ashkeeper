import { useState } from "react";
import { ACTION, BUTTON, FIELD } from "../../lib/constants/styles";
import type { Cinder } from "../../lib/types/chat";
export default function CinderEditor({
  initial,
  existing,
  save,
  remove,
  back,
  pending,
}: {
  initial: Cinder;
  existing: Cinder[];
  save: (c: Cinder) => void;
  remove: () => void;
  back: () => void;
  pending: boolean;
}) {
  const [name, setName] = useState(initial.name);
  const [instruction, setInstruction] = useState(initial.instruction);
  const [confirm, setConfirm] = useState(false);
  const duplicate = existing.some(
    (c) =>
      c.name.toLowerCase() === name.trim().toLowerCase() &&
      (!initial.id || initial.id !== c.id),
  );
  const valid = !!name.trim() && !!instruction.trim() && !duplicate && !pending;
  if (confirm)
    return (
      <div>
        <p className="wrap-anywhere">
          Delete "{initial.name}"? Previous replies stay in your history.
        </p>
        <div className="mt-6 flex justify-end gap-5">
          <button className={BUTTON} onClick={() => setConfirm(false)}>
            Keep
          </button>
          <button
            className={ACTION + " bg-danger!"}
            onClick={remove}
            disabled={pending}
          >
            Delete Cinder
          </button>
        </div>
      </div>
    );
  return (
    <form
      className="space-y-5 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid)
          save({
            id: initial.id ?? crypto.randomUUID(),
            name: name.trim(),
            instruction: instruction.trim(),
          });
      }}
    >
      <label className="block">
        Name
        <input
          className={FIELD + " mt-1.5"}
          placeholder="Rubber duck"
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {duplicate && (
        <span role="alert" className="text-danger">
          A Cinder already uses that name.
        </span>
      )}
      <label className="block">
        Instructions
        <textarea
          className={FIELD + " mt-1.5 min-h-32"}
          maxLength={1600}
          placeholder="Ask me one question at a time about my bug."
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
      </label>
      <div className="flex items-center justify-end gap-5">
        {initial.id && (
          <button
            type="button"
            className={BUTTON + " mr-auto text-danger"}
            onClick={() => setConfirm(true)}
          >
            Delete
          </button>
        )}
        <button type="button" className={BUTTON} onClick={back}>
          Back
        </button>
        <button disabled={!valid} className={ACTION}>
          Save and use
        </button>
      </div>
    </form>
  );
}
