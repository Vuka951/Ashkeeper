import { reviewedMemory } from "../../lib/utils/reviewedMemory";
import ConversationNotes from "./ConversationNotes";
import { stop } from "../../lib/queries/desktop";
import ConversationApproach from "./ConversationApproach";
import RecallPreview from "./RecallPreview";
import { useCurrentNotes } from "../../lib/queries/useCurrentNotes";
import { useEffect, useRef, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import { memories } from "../../lib/queries/memory";
import {
  eligibleTurns,
  memoryDraft,
  type Preferences,
} from "../../lib/queries/intelligence";
import { useRecord } from "../../lib/queries/work";
import type { useChat } from "../../lib/queries/useChat";
import {
  ACTION,
  BUTTON,
  CHECKBOX,
  LABELED_FIELD,
} from "../../lib/constants/styles";
import { readProfile } from "../../lib/utils/inference";
export default function Context({
  chat,
  model,
  close,
}: {
  chat: ReturnType<typeof useChat>;
  model: string;
  close: () => void;
}) {
  const c = chat.active!,
    messages = c.messages;
  const [prefs, set] = useState<Preferences>(messages[0]?.preferences ?? {}),
    [find, search] = useState(""),
    [replacement, replace] = useState(""),
    [suggestion, review] = useState<{ text: string; source: string }>();
  const snippets = useRecord<string[]>(c.project ?? "", "snippets", []);
  const notes = useQuery({
    queryKey: ["memories", c.project ?? null],
    queryFn: () => memories(c.project),
    staleTime: 0,
    gcTime: 0,
  });
  const current = useCurrentNotes(notes.data);
  const turns = useMemo(() => eligibleTurns(messages), [messages]);
  const uses = useMemo(() => {
    const counts = new Map<number, number>();
    for (const message of messages)
      for (const id of new Set(message.memoryIds))
        counts.set(id, (counts.get(id) ?? 0) + 1);
    return counts;
  }, [messages]);
  const [name, rename] = useState(c.title);
  const stats = messages.at(-1)?.stats,
    limit = stats?.context ?? readProfile(model).runtime.context;
  const used =
    (stats?.prompt_tokens ??
      Math.ceil(messages.reduce((n, m) => n + m.content.length, 0) / 4)) +
    (stats?.completion_tokens ?? 0);
  const [days, expire] = useState(0);
  const [restricted, restrict] = useState(true);
  function propose(text: string, source: string) {
    review({ text, source });
    expire(0);
    restrict(true);
  }
  const assistant = chat.cinder?.name;
  const approval = useMemo(
    () =>
      suggestion
        ? reviewedMemory(
            current,
            c.project ?? null,
            suggestion.text,
            restricted ? assistant : undefined,
            days,
          )
        : undefined,
    [suggestion, current, c.project, restricted, assistant, days],
  );
  const [recapDraft, stage] = useState("");
  const active = useRef<AbortController | null>(null);
  function cancel() {
    const controller = active.current;
    if (!controller || controller.signal.aborted) return;
    controller.abort();
    void stop().catch(() => {});
  }
  useEffect(() => cancel, []);
  const enabled = !chat.temporary && chat.useMemory && !chat.cinder?.noMemory;
  const run = useMutation({
    gcTime: 0,
    mutationFn: async (action: string) => {
      if (action === "summary" || action === "suggest") {
        if (!enabled || active.current) return;
        const controller = new AbortController();
        active.current = controller;
        try {
          const text = await memoryDraft(
            model,
            messages,
            action,
            prefs.summary,
            controller.signal,
          );
          if (!controller.signal.aborted) {
            if (action === "summary") stage(text);
            else {
              const turn = turns.find(
                (t) =>
                  !t.userClipped &&
                  t.user.split(/\r?\n/).some((line) => line.trim() === text),
              );
              if (turn) propose(text, turn.user);
            }
          }
        } finally {
          active.current = null;
        }
      }
      if (action === "save") {
        await chat.updateContext(prefs);
        if (name.trim() && name !== c.title)
          await chat.organize.mutateAsync({ ...c, title: name.trim() });
        close();
      }
      if (action === "remember" && approval && enabled) {
        if (approval.error || !notes.data || notes.error)
          throw Error(
            approval.error || "Refresh the current memories before saving.",
          );
        await invoke("save_memory", approval.request);
        await notes.refetch();
        review(undefined);
      }
      if (action === "replace") {
        await chat.replaceCopy(find, replacement);
        close();
      }
    },
  });
  return (
    <>
      {run.isPending &&
        (run.variables === "summary" || run.variables === "suggest") && (
          <button
            type="button"
            className={BUTTON + " text-ember min-h-control"}
            onClick={cancel}
          >
            Stop memory draft
          </button>
        )}
      <fieldset disabled={run.isPending} className="space-y-3 mt-4 text-sm">
        <h3 className="text-ember">What the AI can see</h3>
        <p>
          {stats?.prompt_tokens == null ? "Estimate" : "Last turn"} ·{" "}
          {Math.round((100 * used) / limit)}% of {limit} tokens ·{" "}
          {Math.max(0, limit - used)} remaining
        </p>
        <progress className="w-full" max={limit} value={used} />
        <details>
          <summary className="cursor-pointer">Last assembled request</summary>
          <pre className="whitespace-pre-wrap max-h-72 overflow-auto wrap-anywhere">
            {chat.request?.id === c.id
              ? chat.request.text
              : "Available after sending a message in this session."}
          </pre>
        </details>
        <ConversationApproach prefs={prefs} change={set} />
        <div className="grid gap-3 grid-cols-2">
          <label>
            Conversation name
            <input
              className={LABELED_FIELD}
              maxLength={65}
              value={name}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label>
            Folder
            <input
              className={LABELED_FIELD}
              value={prefs.folder ?? ""}
              maxLength={50}
              onChange={(e) => set({ ...prefs, folder: e.target.value })}
            />
          </label>
          <label>
            Response style
            <input
              className={LABELED_FIELD}
              maxLength={200}
              value={prefs.style ?? ""}
              onChange={(e) => set({ ...prefs, style: e.target.value })}
            />
          </label>
          <label>
            Response length
            <select
              className={LABELED_FIELD}
              value={prefs.length ?? ""}
              onChange={(e) => set({ ...prefs, length: e.target.value })}
            >
              <option value="">Model default</option>
              <option>Brief</option>
              <option>Balanced</option>
              <option>Detailed</option>
            </select>
          </label>
        </div>
        <label className="block">
          Conversation summary
          <textarea
            className={LABELED_FIELD}
            maxLength={2000}
            value={prefs.summary ?? ""}
            onChange={(e) => set({ ...prefs, summary: e.target.value })}
          />
        </label>
        <button
          className={BUTTON + " text-ember"}
          disabled={!model || !enabled}
          onClick={() => run.mutate("summary")}
        >
          Summarise locally
        </button>
        {enabled && (
          <ConversationNotes
            turns={turns}
            summary={prefs.summary ?? ""}
            change={(summary) => set({ ...prefs, summary })}
          />
        )}
        {!enabled && (
          <p className="text-muted">
            Enable memory to draft a summary or preference.
          </p>
        )}
        {recapDraft && (
          <div className="space-y-2">
            <h4>Proposed summary</h4>
            <p className="whitespace-pre-wrap wrap-anywhere">{recapDraft}</p>
            <div className="flex items-center flex-wrap gap-3">
              <button
                type="button"
                className={BUTTON + " text-ember min-h-control"}
                onClick={() => {
                  set({ ...prefs, summary: recapDraft });
                  stage("");
                }}
              >
                Use proposed summary
              </button>
              <button
                type="button"
                className={BUTTON + " min-h-control"}
                onClick={() => stage("")}
              >
                Discard summary draft
              </button>
            </div>
          </div>
        )}
        <label className="block">
          <input
            className={CHECKBOX}
            type="checkbox"
            checked={!!prefs.auto}
            onChange={(e) => set({ ...prefs, auto: e.target.checked })}
          />{" "}
          Refresh every six exchanges using the chat model
        </label>
        {notes.data && (
          <RecallPreview
            notes={current}
            model={model}
            project={c.project}
            assistant={chat.cinder?.name}
            enabled={enabled}
            excluded={prefs.excluded}
          />
        )}
        <details>
          <summary className="cursor-pointer">
            Memory sources and exclusions
          </summary>
          <p>
            Uncheck a memory to exclude it from future replies here. Your
            conversation memory switch still applies.
          </p>
          {current.map((n) => (
            <label key={n.id} className="block my-2">
              <input
                className={CHECKBOX}
                type="checkbox"
                checked={!prefs.excluded?.includes(n.id)}
                onChange={(e) =>
                  set({
                    ...prefs,
                    excluded: e.target.checked
                      ? prefs.excluded?.filter((id) => id !== n.id)
                      : [...(prefs.excluded ?? []), n.id],
                  })
                }
              />{" "}
              {n.text} · {uses.get(n.id) ?? 0} replies supplied
            </label>
          ))}
          <button
            className={BUTTON}
            disabled={!model || !enabled}
            onClick={() => run.mutate("suggest")}
          >
            Suggest a memory
          </button>
          {enabled && turns.some((t) => !t.userClipped) && (
            <details>
              <summary className="cursor-pointer">Use my own wording</summary>
              <p className="text-muted">
                Choose a complete message from recent eligible exchanges. Edit
                it before approval.
              </p>
              {turns
                .filter((t) => !t.userClipped)
                .map((turn) => (
                  <button
                    type="button"
                    className={
                      BUTTON + " block min-h-control text-left wrap-anywhere"
                    }
                    key={turn.index}
                    onClick={() => {
                      run.reset();
                      propose(turn.user, turn.user);
                    }}
                  >
                    Review · {turn.user}
                  </button>
                ))}
            </details>
          )}
          {run.variables === "remember" && run.isSuccess && (
            <p role="status">Saved on this device.</p>
          )}
          {enabled && suggestion && approval && (
            <div className="space-y-2 mt-3 border-t border-line pt-3">
              <p className="text-muted wrap-anywhere">
                Your message · {suggestion.source}
              </p>
              <label className="block">
                Review before saving
                <textarea
                  className={LABELED_FIELD}
                  value={suggestion.text}
                  maxLength={800}
                  onChange={(e) =>
                    review({ ...suggestion, text: e.target.value })
                  }
                />
              </label>
              <p className="text-muted">
                {c.project ? "This project" : "Global · All chats"} ·{" "}
                {approval.length} / 800 characters
              </p>
              {assistant && (
                <label className="block my-2 wrap-anywhere">
                  <input
                    type="checkbox"
                    className={CHECKBOX}
                    checked={restricted}
                    onChange={(event) => restrict(event.target.checked)}
                  />{" "}
                  Only for {assistant}
                </label>
              )}
              <label className="block my-2">
                Keep memory for
                <select
                  className={LABELED_FIELD}
                  value={days}
                  onChange={(event) => expire(Number(event.target.value))}
                >
                  {[0, 1, 7, 30, 90].map((day) => (
                    <option key={day} value={day}>
                      {day === 0
                        ? "Until deleted"
                        : day === 1
                          ? "One day"
                          : day + " days"}
                    </option>
                  ))}
                </select>
              </label>
              {approval.matches.slice(0, 3).map(({ kind, note }) => (
                <p key={note.id} className="text-ember wrap-anywhere">
                  {kind} · {note.project ? "Project" : "Global"} · {note.text}
                </p>
              ))}
              {approval.error && (
                <p role="alert" className="text-danger">
                  {approval.error}
                </p>
              )}
              <p className="text-muted text-caption">
                Approving saves this memory immediately. Conversation settings
                are saved separately.
              </p>
              <div className="flex items-center flex-wrap gap-3">
                <button
                  className={ACTION}
                  disabled={!!approval.error || !notes.data || !!notes.error}
                  onClick={() => run.mutate("remember")}
                >
                  Approve memory
                </button>
                <button
                  type="button"
                  className={BUTTON + " min-h-control"}
                  onClick={() => review(undefined)}
                >
                  Discard suggestion
                </button>
              </div>
            </div>
          )}
        </details>
        <button className={ACTION} onClick={() => run.mutate("save")}>
          Save conversation settings
        </button>
        <details>
          <summary className="cursor-pointer">
            Find and replace in a copy
          </summary>
          <label className="block">
            Find literal text
            <input
              className={LABELED_FIELD}
              value={find}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label className="block">
            Replace with
            <input
              className={LABELED_FIELD}
              value={replacement}
              onChange={(e) => replace(e.target.value)}
            />
          </label>
          <button
            className={BUTTON}
            disabled={!find || !messages.some((m) => m.content.includes(find))}
            onClick={() => run.mutate("replace")}
          >
            Create edited branch
          </button>
        </details>
        <details>
          <summary className="cursor-pointer">Reusable messages</summary>
          <button
            className={BUTTON}
            disabled={!snippets.ready || !chat.text.trim()}
            onClick={() =>
              snippets.set([...new Set([...snippets.value, chat.text])])
            }
          >
            Save current draft as template
          </button>
          {snippets.value.map((t, i) => (
            <div key={i} className="flex gap-2">
              <button
                className={BUTTON + " truncate"}
                onClick={() => {
                  chat.setText(chat.text + t);
                  close();
                }}
              >
                {t.slice(0, 55)}
              </button>
              <button
                className={BUTTON}
                onClick={() =>
                  snippets.set(snippets.value.filter((x) => x !== t))
                }
              >
                Remove
              </button>
            </div>
          ))}
        </details>
        {(notes.error || run.error || snippets.error) && (
          <p role="alert">
            {String(notes.error || run.error || snippets.error)}
          </p>
        )}
      </fieldset>
    </>
  );
}
