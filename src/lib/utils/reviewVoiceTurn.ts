import { voiceCommand } from "./speech";

// Stopping the microphone never depends on approval. All other speech,
// including replay requests, is reviewed before it reaches any router.
export async function reviewVoiceTurn(
  text: string,
  review: boolean,
  inspect: (text: string) => Promise<string | undefined>,
) {
  if (!text.trim() || voiceCommand(text) === "end") return;
  const approved = review ? await inspect(text) : text;
  if (!approved?.trim() || voiceCommand(approved) === "end") return;
  return approved;
}
