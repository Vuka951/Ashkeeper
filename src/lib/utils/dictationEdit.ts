type Draft = Pick<
  HTMLTextAreaElement,
  "isConnected" | "value" | "selectionStart" | "selectionEnd"
>;

// Undo belongs only to the same mounted composer, before any other edit.
export function sameDraft(field: Draft, current: Draft | null, value: string) {
  return field === current && field.isConnected && field.value === value;
}
export function restoreCaret(
  field: HTMLTextAreaElement,
  current: () => HTMLTextAreaElement | null,
  value: string,
  start: number,
  end = start,
) {
  requestAnimationFrame(() => {
    if (document.hidden || !sameDraft(field, current(), value)) return;
    field.focus();
    field.setSelectionRange(start, end);
  });
}
