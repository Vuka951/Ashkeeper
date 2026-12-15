import type { Location, Hit } from "../utils/folders";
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
  edit_allowed?: boolean;
};
export type Folder = {
  id: string;
  path: string;
  desktop: boolean;
  location?: Location;
};
export function choose(
  permissions: Permissions & {
    chat?: boolean;
    edit?: "ask" | "allow";
    duplicate?: "ask" | "allow";
    move_copies?: "ask" | "allow";
  },
  location?: Location,
  hit?: Hit,
  id?: string,
) {
  return invoke<Folder | null>("choose_workspace", {
    permissions,
    location,
    hit,
    id,
  });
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
          "Choose one tool for the user. Reply with a JSON object only. " +
          (menu.length
            ? 'For a saved command return its number and just the argument from the user. Never put the command name in input. Example: if command 3 is "Start project" and the user says "Start a project called Atlas", return {"command":3,"input":"Atlas"}. If no argument is needed use "". Available commands:\n' +
              menu.map((c, i) => i + 1 + ". " + c.name).join("\n") +
              "\nFor other tasks, "
            : "") +
          'search filenames with {"kind":"find","value":"invoice"} or make a folder with {"kind":"create","value":"Trip"}. No paths. Return {} for anything else.',
      },
      { role: "user", content: task },
    ],
    emit: (chunk) => {
      result += chunk;
    },
  });
  return complete ? suggestion(result, menu) : null;
}
