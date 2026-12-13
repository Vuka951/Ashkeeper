export function spokenText(text: string) {
  return text
    .replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*/gm, " Code block. ")
    .replace(/!?\[([^\]]*)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "link")
    .replace(/^\s*(?:#{1,6}|>|[-*+])\s+/gm, "")
    .replace(/[`*]|__|~~/g, "")
    .trim();
}
export function insertSpeech(
  draft: string,
  text: string,
  start: number,
  end: number,
) {
  const before = draft.slice(0, start);
  const after = draft.slice(end);
  const left = before + (/\S$/.test(before) ? " " : "") + text.trim();
  return {
    value: left + (/^[\p{L}\p{N}]/u.test(after) ? " " : "") + after,
    caret: left.length,
  };
}
