import type { DragEvent } from "react";
// Board-only payloads carry no document name, chat title or text.
// Notes and prompts still support ordinary plain-text drops in chat.
const format = "application/x-ashkeeper-link";
let active: { key: string; project: string; id: string } | undefined;
export function boardDrag(project: string, id: string, text?: string) {
  return {
    draggable: true,
    title: text ? "Drag to the board or chat" : "Drag to the creative board",
    onDragStart(e: DragEvent) {
      const key = crypto.randomUUID();
      active = { key, project, id };
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(format, key);
      if (text) e.dataTransfer.setData("text/plain", text);
    },
    onDragEnd() {
      active = undefined;
    },
  };
}
export function boardCandidate(transfer: DataTransfer, project: string) {
  return transfer.types.includes(format) && active?.project === project
    ? active.id
    : undefined;
}
export function consumeLink(transfer: DataTransfer, project: string) {
  const id = boardCandidate(transfer, project);
  if (!id || transfer.getData(format) !== active?.key) return;
  active = undefined;
  return id;
}
