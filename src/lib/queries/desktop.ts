import type { Tool, Turn } from "../utils/toolCatalog";
import { invoke, Channel } from "@tauri-apps/api/core";
import { queryOptions } from "@tanstack/react-query";
import type { Chat, Model } from "../types/chat";
import type { prompt } from "../utils/prompt";
export const historyOptions = queryOptions({
  queryKey: ["history"],
  queryFn: () => invoke<Chat[]>("history"),
});
export const modelOptions = queryOptions({
  queryKey: ["models"],
  queryFn: () => invoke<Model[]>("models"),
});
export const readyOptions = queryOptions({
  queryKey: ["ready"],
  queryFn: () => invoke<boolean>("ready"),
});
export function save(chat: Chat) {
  return invoke<void>("save_chat", { chat });
}
export function remove(id: string) {
  return invoke<void>("delete_chat", { id });
}
export function addModel() {
  return invoke<string | null>("add_model");
}
export function download(
  variant: "2B" | "4B",
  onProgress: (bytes: number) => void,
) {
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke<string>("download", { variant, progress });
}
export function stop() {
  return invoke<void>("stop");
}
export async function reply({
  model,
  thinking,
  messages,
  tools,
  onTool,
  emit,
}: {
  model: string;
  thinking: boolean;
  messages: ReturnType<typeof prompt> | Turn[];
  tools?: Tool[];
  onTool?: (raw: string) => void;
  emit: (text: string) => void;
}) {
  const tokens = new Channel<string>();
  tokens.onmessage = emit;
  const result = await invoke<boolean | { calls: unknown }>("reply", {
    request: { model, thinking, messages, tools, conversational: !!onTool },
    tokens,
  });
  if (typeof result === "boolean") return result;
  (onTool ?? emit)(JSON.stringify(result));
  return true;
}
