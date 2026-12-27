import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";
import {
  readCorrections,
  correctTranscript,
  type Correction,
} from "../../lib/utils/transcriptCorrections";
import { LABELED_FIELD, BUTTON, ACTION } from "../../lib/constants/styles";
type Props = { scope: string; text: string; change: (s: string) => void };
const kind = "dictation-corrections-v1";

async function readRules(scope: string) {
  const raw = await invoke<string | null>("workspace_record", {
    scope,
    kind,
    data: null,
  });
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw Error("Invalid corrections list.");
  return readCorrections(data);
}

function Rules({ scope, text, change }: Props) {
  const [from, heard] = useState(""),
    [to, replace] = useState("");
  const [issue, report] = useState("");
  const client = useQueryClient();
  const key = [kind, scope];
  const list = useQuery({
    queryKey: key,
    queryFn: () => readRules(scope),
    staleTime: Infinity,
    networkMode: "always",
    retry: false,
    gcTime: 0,
  });
  const save = useMutation({
    scope: { id: JSON.stringify(key) },
    networkMode: "always",
    gcTime: 0,
    mutationFn: async (value: Correction[]) => {
      const rules = readCorrections(value);
      if (JSON.stringify(await readRules(scope)) !== JSON.stringify(list.data))
        throw Error("Saved corrections changed. Reopen them before saving.");
      await invoke("workspace_record", {
        scope,
        kind,
        data: JSON.stringify(rules),
      });
      return rules;
    },
    onSuccess: (rules) => {
      client.setQueryData(key, rules);
      report("");
      heard("");
      replace("");
    },
  });
  if (list.error)
    return (
      <p role="alert">
        Couldn’t load corrections.{" "}
        <button
          type="button"
          className={BUTTON + " text-ember min-h-control"}
          onClick={() => list.refetch()}
        >
          Retry
        </button>
      </p>
    );
  if (!list.data) return <p role="status">Reading corrections…</p>;
  const rules = list.data;
  return (
    <fieldset className="space-y-2 min-w-0" disabled={save.isPending}>
      <p className="text-muted">
        {scope ? "This project only." : "Outside projects only."} Saving a
        correction stores both phrases locally. Apply them only when you choose.
      </p>
      {rules.map((r, i) => (
        <div className="flex items-center gap-2" key={r.from}>
          <span className="min-w-0 flex-1 wrap-anywhere">
            {r.from} → {r.to}
          </span>
          <button
            type="button"
            aria-label={"Remove correction " + r.from}
            className={BUTTON + " min-h-control text-muted"}
            onClick={() => save.mutate(rules.filter((_, n) => n !== i))}
          >
            Remove
          </button>
        </div>
      ))}
      {rules.length > 0 && (
        <button
          type="button"
          className={ACTION}
          onClick={() => {
            try {
              change(correctTranscript(text, rules));
              report("");
            } catch (error) {
              report(
                error instanceof Error
                  ? error.message
                  : "Couldn’t apply these corrections.",
              );
            }
          }}
        >
          Apply corrections
        </button>
      )}
      {rules.length < 32 && (
        <>
          <label className="block">
            Heard phrase
            <input
              className={LABELED_FIELD}
              maxLength={80}
              value={from}
              onChange={(e) => heard(e.target.value)}
            />
          </label>
          <label className="block">
            Replace with
            <input
              className={LABELED_FIELD}
              maxLength={80}
              value={to}
              onChange={(e) => replace(e.target.value)}
            />
          </label>
          <button
            type="button"
            className={BUTTON + " min-h-control text-ember"}
            disabled={!from.trim() || !to.trim()}
            onClick={() => save.mutate([...rules, { from, to }])}
          >
            Save correction
          </button>
        </>
      )}
      {issue && <p role="alert">{issue}</p>}
      {save.error && (
        <p role="alert">
          {save.error instanceof Error
            ? save.error.message
            : "Couldn’t save corrections."}
        </p>
      )}
    </fieldset>
  );
}
export default function TranscriptCorrections(props: Props) {
  const [open, show] = useState(false);
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary className="cursor-pointer text-ember">Saved corrections</summary>
      {open && <Rules {...props} key={props.scope} />}
    </details>
  );
}
