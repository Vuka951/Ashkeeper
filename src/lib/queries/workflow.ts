import { reply } from "./desktop";
import { prompt } from "../utils/prompt";
import type { Workflow } from "../types/chat";

export type StepResult = { name: string; output: string; complete: boolean };
export async function runWorkflow({
  flow,
  model,
  input,
  signal,
  onChange,
}: {
  flow: Workflow;
  model: string;
  input: string;
  signal: AbortSignal;
  onChange: (results: StepResult[]) => void;
}) {
  const count = flow.steps.length + (flow.files?.length ?? 0);
  if (!flow.steps.length || count < 2 || count > 5 || !input.trim())
    throw Error("Choose two to five steps and give the first step some text.");
  let next = input;
  const results: StepResult[] = [];
  for (const step of flow.steps) {
    if (signal.aborted) return;
    if (next.length > 6000)
      throw Error(
        "This step needs a shorter input. Keep it under 6,000 characters.",
      );
    const current = { name: step.name, output: "", complete: false };
    const publish = () => onChange([...results, { ...current }]);
    publish();
    const completed = await reply({
      model,
      thinking: false,
      messages: prompt([], next, step, null),
      emit: (chunk) => {
        current.output += chunk;
        publish();
      },
    });
    if (!completed || signal.aborted) return;
    next = current.output.trim();
    if (!next)
      throw Error(
        "This step returned no text. Try more specific instructions.",
      );
    current.complete = true;
    publish();
    results.push(current);
  }
  return next;
}
