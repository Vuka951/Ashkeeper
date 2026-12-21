import { useMutation, useQuery } from "@tanstack/react-query";
import { useState, useRef } from "react";
import { useRecord } from "../../lib/queries/work";
import { modelOptions, stop } from "../../lib/queries/desktop";
import { infer } from "../../lib/queries/intelligence";
import { ACTION, BUTTON, LABELED_FIELD } from "../../lib/constants/styles";
import { exportFile } from "../../lib/utils/export";
import type { Project } from "../../lib/queries/projects";
const recipes = {
  "Fantasy location": [
    "Describe this place with landmarks and routes",
    "Write its history and inhabitants",
    "Write an overhead map prompt for Canvas",
    "Write a soundscape prompt for Studio",
  ],
  "Study notes": [
    "Extract key facts with supporting quotations",
    "Produce flashcards",
    "Write a quiz followed by an answer key",
  ],
  "Illustrated story": [
    "Draft an outline and cast",
    "Write the story",
    "List one illustration prompt per scene",
  ],
  "Document review": [
    "Compare the supplied texts and list differences with short quotations",
    "Identify conflicting claims and uncertainties",
    "Draft a concise report",
  ],
  Podcast: [
    "Create a two-speaker outline",
    "Write the dialogue with speaker names",
    "Suggest music and production cues",
  ],
};
type Flow = { name: string; steps: string[]; input: string; output: string[] };
const first = {
  name: "Fantasy location",
  steps: recipes["Fantasy location"],
  input: "",
  output: [],
};
export default function Workflow({
  p,
  insert,
}: {
  p: Project;
  insert: (s: string) => void;
}) {
  const flows = useRecord<Flow[]>(p.id, "workflows", [first]);
  const [index, pick] = useState(0),
    cancel = useRef(false);
  const current = flows.value[index] ?? first;
  function edit(fields: Partial<Flow>) {
    flows.set((a) => a.map((f, i) => (i === index ? { ...f, ...fields } : f)));
  }
  const models = useQuery(modelOptions),
    model = p.model || models.data?.[0]?.id;
  const run = useMutation({
    mutationFn: async (from: number) => {
      cancel.current = false;
      const output = current.output.slice(0, from);
      edit({ output });
      for (let i = from; i < current.steps.length; i++) {
        if (cancel.current) return;
        const answer = await infer(
          model!,
          current.steps[i],
          current.input +
            "\n" +
            output.join("\n").slice(current.input.length - 8400),
        );
        if (cancel.current) return;
        output.push(answer);
        edit({ output: [...output] });
      }
    },
  });
  const markdown = current.output
    .map((o, i) => "## " + current.steps[i] + "\n\n" + o)
    .join("\n\n");
  const download = useMutation({
    mutationFn: () => exportFile("md", markdown),
  });
  return (
    <details className="my-4">
      <summary className="cursor-pointer text-ember">Local workflows</summary>
      <p>
        Text steps use the project model, the brief and recent results, up to
        8,400 characters combined. Review the results before using them. Keep
        this workspace open while running.
      </p>
      <fieldset disabled={!flows.ready || run.isPending} className="space-y-3">
        <label className="block">
          Saved workflow
          <select
            className={LABELED_FIELD}
            value={index}
            onChange={(e) => pick(+e.target.value)}
          >
            {flows.value.map((f, i) => (
              <option key={i} value={i}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        {Object.entries(recipes).map(([name, steps]) => (
          <button
            key={name}
            className={BUTTON}
            onClick={() => {
              pick(flows.value.length);
              flows.set([...flows.value, { ...first, name, steps }]);
            }}
          >
            + {name}
          </button>
        ))}
        <label className="block">
          Workflow name
          <input
            className={LABELED_FIELD}
            value={current.name}
            onChange={(e) => edit({ name: e.target.value })}
          />
        </label>
        <label className="block">
          Workflow brief
          <textarea
            className={LABELED_FIELD}
            maxLength={8000}
            value={current.input}
            onChange={(e) => edit({ input: e.target.value, output: [] })}
          />
        </label>
        {current.steps.map((step, i) => (
          <div key={i}>
            <label>
              Step {i + 1}
              <textarea
                className={LABELED_FIELD}
                maxLength={1000}
                value={step}
                onChange={(e) =>
                  edit({
                    steps: current.steps.map((v, j) =>
                      j === i ? e.target.value : v,
                    ),
                    output: current.output.slice(0, i),
                  })
                }
              />
            </label>
            <button
              className={BUTTON}
              disabled={!i}
              onClick={() => {
                const steps = current.steps.slice();
                steps.splice(i, 1);
                steps.splice(i - 1, 0, step);
                edit({ steps, output: [] });
              }}
            >
              Move up
            </button>
            <button
              className={BUTTON}
              disabled={current.steps.length === 1}
              onClick={() =>
                edit({
                  steps: current.steps.filter((_, j) => i !== j),
                  output: [],
                })
              }
            >
              Remove step
            </button>
            {current.output[i] && (
              <>
                <p className="whitespace-pre-wrap">{current.output[i]}</p>
                <button
                  className={BUTTON}
                  onClick={() => insert(current.output[i])}
                >
                  Send to draft
                </button>
              </>
            )}
          </div>
        ))}
        <button
          className={BUTTON}
          disabled={current.steps.length >= 12}
          onClick={() => edit({ steps: [...current.steps, ""] })}
        >
          Add step
        </button>
        <button
          className={ACTION}
          disabled={
            !model ||
            !current.input.trim() ||
            current.steps.some((s) => !s.trim())
          }
          onClick={() => run.mutate(0)}
        >
          Run workflow
        </button>
        {current.output.length > 0 &&
          current.output.length < current.steps.length && (
            <button
              className={BUTTON}
              disabled={!model}
              onClick={() => run.mutate(current.output.length)}
            >
              Continue workflow
            </button>
          )}
        <button
          className={BUTTON}
          disabled={!markdown}
          onClick={() => download.mutate()}
        >
          Export Markdown
        </button>
        <button
          className={BUTTON}
          disabled={flows.value.length < 2}
          onClick={() => {
            if (confirm("Delete this workflow and its results?")) {
              flows.set(flows.value.filter((_, j) => index !== j));
              pick(0);
            }
          }}
        >
          Delete workflow
        </button>
      </fieldset>
      {run.isPending && (
        <button
          className={BUTTON}
          onClick={() => {
            cancel.current = true;
            void stop();
          }}
        >
          Stop step {current.output.length + 1}
        </button>
      )}
      {(flows.error || run.error || download.error) && (
        <p role="alert">{String(flows.error || run.error || download.error)}</p>
      )}
    </details>
  );
}
