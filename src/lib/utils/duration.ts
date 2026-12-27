import type { Answer } from "./calculation";

export function duration(text: string): Answer | undefined {
  if (!/^duration\s/i.test(text)) return;
  const parts = text
    .slice(9)
    .trim()
    .split(/\s*\+\s*/);
  const steps = parts.map((part) => {
    const match = part.match(/^(\d{1,6}):([0-5]\d)(?::([0-5]\d))?$/);
    if (!match)
      throw Error("Use duration H:MM:SS + H:MM:SS. Seconds are optional.");
    return (
      Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] ?? 0)
    );
  });
  const total = steps.reduce((a, b) => a + b, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    value:
      Math.floor(total / 3600) +
      ":" +
      pad(Math.floor(total / 60) % 60) +
      ":" +
      pad(total % 60),
    steps: [
      ...steps.map((n, i) => parts[i] + " → " + n + " seconds"),
      "Total · " + total + " seconds",
    ],
  };
}
