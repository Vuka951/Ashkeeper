import { invoke } from "@tauri-apps/api/core";
import { reply } from "./desktop";
import { parsePlan, type Plan } from "../utils/plan";
export type Report = {
  matches: string[];
  limited: boolean;
  skipped: number;
  created: boolean;
};
export function runAction(action: Plan) {
  return invoke<Report | null>("file_action", { action });
}
export async function planAction({
  model,
  task,
}: {
  model: string;
  task: string;
}) {
  let result = "";
  const complete = await reply({
    model,
    thinking: false,
    messages: [
      {
        role: "system",
        content:
          'Suggest ONE file operation. Return one JSON object and nothing else. For filename search: {"kind":"find","value":"partial filename"}. For creating one folder: {"kind":"create","value":"folder name"}. No paths. For anything else return {}. Do not execute anything.',
      },
      { role: "user", content: task },
    ],
    emit: (chunk) => {
      result += chunk;
    },
  });
  if (!complete) return null;
  return parsePlan(result);
}
