import type { Stats, Inference } from "../utils/inference";
import { enqueue } from "./downloads";
import { quickDownloads } from "../constants/downloads";
import type { Variant } from "../constants/downloads";
import { invoke, Channel } from "@tauri-apps/api/core";
import { queryOptions } from "@tanstack/react-query";
import type { Chat, ChatSummary, Model } from "../types/chat";
import type { prompt } from "../utils/prompt";
export const historyOptions = queryOptions({
  queryKey: ["history"],
  queryFn: () => invoke<ChatSummary[]>("history"),
});
export const modelOptions = queryOptions({
  queryKey: ["models"],
  queryFn: () => invoke<Model[]>("models"),
});
export const readyOptions = queryOptions({
  queryKey: ["ready"],
  queryFn: () => invoke<boolean>("ready"),
});
export function save(
  chat: Chat,
  uploads: { id: string; png: string }[],
  source?: string,
) {
  return invoke<void>("save_chat", { chat, uploads, source });
}
export function remove(id: string) {
  return invoke<void>("delete_chat", { id });
}
export function addModel() {
  return invoke<string | null>("add_model");
}
export function download(
  variant: Variant,
  onProgress: (bytes: number) => void,
) {
  const item = quickDownloads.find((m) => m.variant === variant)!;
  return enqueue<string>(
    "download",
    { variant },
    item.name,
    item.bytes,
    onProgress,
  );
}
export function stop() {
  return invoke<void>("stop");
}
export async function reply({
  during,
  route,
  responseFormat,
  images,
  settings,
  canvasPrompt,
  library,
  model,
  thinking,
  messages,
  emit,
}: {
  during?: boolean;
  route?: boolean;
  responseFormat?: "code_edits" | "screen_advice";
  images?: string[];
  settings?: Inference;
  canvasPrompt?: boolean;
  library?: boolean;
  model: string;
  thinking: boolean;
  messages: ReturnType<typeof prompt>;
  emit: (text: string) => void;
}) {
  const tokens = new Channel<string>();
  tokens.onmessage = emit;
  return invoke<(Stats & { truncated: boolean }) | null>("reply", {
    during,
    request: {
      route,
      response_format: responseFormat,
      model,
      settings,
      thinking,
      messages,
      images,
      canvas_prompt: canvasPrompt,
      library,
    },
    tokens,
  });
}
