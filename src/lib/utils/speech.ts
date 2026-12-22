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

export function voiceRecovery(error: unknown) {
  const reason = String(error).replace(/^Error: /, "");
  if (/no speech detected/i.test(reason))
    return "I didn’t hear anything. Check your microphone and try again.";
  if (/transcription failed/i.test(reason))
    return "I couldn’t transcribe that. Check Whisper in Voice settings.";
  if (
    /lost the microphone|unsupported microphone|couldn.t read your microphone/i.test(
      reason,
    )
  )
    return "I lost the microphone. Check your default input device, then restart voice chat.";
  return reason;
}
