// A closed or unfinished Markdown block gets one spoken cue. Keep only the
// fence marker between lines, so a streamed code sample is never rescanned.
export function speechLines() {
  let fence = "";
  return (line: string) => {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (marker && marker[1].startsWith(fence) && !marker[2].trim())
        fence = "";
      return "";
    }
    if (!marker) return line;
    fence = marker[1];
    return " Code block. ";
  };
}

export function spokenText(text: string) {
  return text
    .split(/\r?\n/)
    .map(speechLines())
    .filter((line) => line !== "")
    .join("\n")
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

// Only standalone commands belong to the running voice conversation. A
// quoted command or a longer request must reach the normal chat router.
export function voiceCommand(text: string) {
  const request = text
    .trim()
    .toLowerCase()
    .replace(/[.!?…]+$/, "")
    .replace(/^please,?\s+|,?\s+please$/g, "");
  const paced =
    /^(?:repeat that|say that(?: again)?) (slower|more slowly|faster)$/.exec(
      request,
    );
  if (paced) return paced[1] === "faster" ? "faster" : "slower";
  if (/^(?:end voice chat|stop listening)$/.test(request)) return "end";
  if (
    /^(?:repeat (?:that|your (?:last )?(?:reply|answer))|say that again)$/.test(
      request,
    )
  )
    return "repeat";
  return "ask";
}

export function replaySpeed(
  speed: number,
  command: ReturnType<typeof voiceCommand>,
) {
  const shift = command === "slower" ? -40 : command === "faster" ? 40 : 0;
  return Math.min(260, Math.max(100, speed + shift));
}
