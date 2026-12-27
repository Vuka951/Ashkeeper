import { spokenText } from "./speech";

export const sampleLimit = 400;
export const defaultSample =
  "Welcome to Ashkeeper. Shall we plan our next adventure?";
export function voiceSample(value: string) {
  if (
    value.length > sampleLimit ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
  )
    return;
  const text = value.trim() || defaultSample;
  const spoken = spokenText(text);
  if (!spoken) return;
  return { text, spoken };
}
