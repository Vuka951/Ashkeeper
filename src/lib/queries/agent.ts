import { invoke } from "@tauri-apps/api/core";
import { reply } from "./desktop";
import {
  suggestion,
  type Plan,
  type Command,
  type Permissions,
} from "../utils/plan";

export type Report = {
  matches: string[];
  limited: boolean;
  skipped: number;
  created: boolean;
};
export type Folder = { id: string; path: string };
export function choose(permissions: Permissions) {
  return invoke<Folder | null>("choose_workspace", { permissions });
}
export function forget() {
  return invoke<void>("forget_workspace");
}
export async function execute({
  steps,
  id,
  record,
  signal,
}: {
  steps: Plan[];
  id: string;
  record: (step: Plan, report: Report) => void;
  signal: AbortSignal;
}) {
  for (const step of steps) {
    if (signal.aborted) throw Error("Stopped. Completed steps stay in place.");
    const report = await invoke<Report | null>("file_action", {
      action: step,
      id,
    });
    if (!report) throw Error("Permission declined. No further steps ran.");
    record(step, report);
  }
}
export async function planAction({
  model,
  task,
  commands,
}: {
  model: string;
  task: string;
  commands: Command[];
}) {
  let result = "";
  const menu = commands.slice(0, 20);
  const complete = await reply({
    model,
    thinking: false,
    messages: [
      {
        role: "system",
        content:
          "Suggest one action. Output only JSON. " +
          (menu.length
            ? 'Prefer a numbered saved command. Example {"command":1,"input":"Trip"}. Use an empty input if unnecessary. Names: ' +
              JSON.stringify(menu.map((c, i) => [i + 1, c.name])) +
              ". "
            : "") +
          'Otherwise find a filename with {"kind":"find","value":"invoice"} or make a folder with {"kind":"create","value":"Trip"}. No paths. Return {} for anything else.',
      },
      { role: "user", content: task },
    ],
    emit: (chunk) => {
      result += chunk;
    },
  });
  return complete ? suggestion(result, menu) : null;
}
