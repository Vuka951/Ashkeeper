import { useMutation, useQuery } from "@tanstack/react-query";
import { modelOptions, reply, stop } from "../../lib/queries/desktop";
import { CHECKBOX } from "../../lib/constants/styles";
import { useEffect, useRef, useState } from "react";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import type { Cinder } from "../../lib/types/chat";
export default function CinderEditor({
  writer,
  initial,
  existing,
  save,
  remove,
  back,
  pending,
}: {
  writer?: string;
  initial: Cinder;
  existing: Cinder[];
  save: (c: Cinder) => void;
  remove: () => void;
  back: () => void;
  pending: boolean;
}) {
  const models = useQuery(modelOptions);
  const [model, prefer] = useState(initial.model ?? ""),
    [temperature, tune] = useState(String(initial.temperature ?? "")),
    [noMemory, deny] = useState(initial.noMemory ?? false),
    [avatar, icon] = useState(initial.avatar ?? "");
  const [name, setName] = useState(initial.name);
  const [instruction, setInstruction] = useState(initial.instruction);
  const [confirm, setConfirm] = useState(false);
  const duplicate = existing.some(
    (c) =>
      c.name.toLowerCase() === name.trim().toLowerCase() &&
      (!initial.id || initial.id !== c.id),
  );
  const draft = useMutation({
    mutationFn: async () => {
      let text = "";
      const result = await reply({
        model: writer!,
        thinking: false,
        messages: [
          {
            role: "system",
            content:
              "Write concise reusable instructions for an offline chat assistant. Output only instructions under 150 words, no heading. Preserve the purpose. Do not promise file access or external actions.",
          },
          { role: "user", content: instruction.trim() || name.trim() },
        ],
        emit: (chunk) => {
          text += chunk;
        },
      });
      return result ? text.trim().slice(0, 1600) : "";
    },
  });
  const running = useRef(false);
  useEffect(() => {
    running.current = draft.isPending;
  }, [draft.isPending]);
  useEffect(
    () => () => {
      if (running.current) void stop();
    },
    [],
  );
  const valid =
    !draft.isPending &&
    !!name.trim() &&
    !!instruction.trim() &&
    !duplicate &&
    !pending;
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
            model: model || undefined,
            temperature: temperature ? Number(temperature) : undefined,
            noMemory: noMemory || undefined,
            avatar: avatar || undefined,
          });
      }}
    >
      <label className="block">
        Name
        <input
          className={LABELED_FIELD}
          placeholder="Rubber duck"
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <details className="space-y-3">
        <summary className="text-ember cursor-pointer">
          Assistant settings
        </summary>
        <label className="block">
          Assistant icon
          <input
            className={LABELED_FIELD}
            maxLength={8}
            value={avatar}
            onChange={(e) => icon(e.target.value)}
          />
        </label>
        <label className="block">
          Preferred model
          <select
            className={LABELED_FIELD}
            value={model}
            onChange={(e) => prefer(e.target.value)}
          >
            <option value="">Current model</option>
            {models.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          Assistant temperature
          <select
            className={LABELED_FIELD}
            value={temperature}
            onChange={(e) => tune(e.target.value)}
          >
            <option value="">Model default</option>
            {[0, 0.25, 0.5, 0.75, 1, 1.25].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <input
            type="checkbox"
            className={CHECKBOX}
            checked={noMemory}
            onChange={(e) => deny(e.target.checked)}
          />{" "}
          Exclude personal memories
        </label>
      </details>
      {duplicate && (
        <span role="alert" className="text-danger">
          A Cinder already uses that name.
        </span>
      )}
      <label className="block">
        Instructions
        <textarea
          className={LABELED_FIELD}
          maxLength={1600}
          placeholder="Ask me one question at a time about my bug."
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
      </label>
      {writer && (
        <div>
          {draft.isPending ? (
            <button
              type="button"
              className={BUTTON}
              onClick={() => void stop()}
            >
              Stop drafting
            </button>
          ) : (
            <button
              type="button"
              className={BUTTON + " text-ember min-h-control"}
              disabled={pending || !(instruction.trim() || name.trim())}
              onClick={() => draft.mutate()}
            >
              Draft instructions locally
            </button>
          )}
          {draft.error && <p role="alert">{String(draft.error)}</p>}
          {draft.data && (
            <>
              <p className="whitespace-pre-wrap wrap-anywhere">{draft.data}</p>
              <button
                className={BUTTON + " min-h-control text-ember"}
                type="button"
                onClick={() => {
                  setInstruction(draft.data);
                  draft.reset();
                }}
              >
                Use suggestion
              </button>
            </>
          )}
        </div>
      )}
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
