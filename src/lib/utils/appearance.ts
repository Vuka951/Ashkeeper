export const choices = {
  theme: ["Theme", "Dark", "Light", "System", "Midnight", "Woodland"],
  accent: ["Accent", "Ember", "Mint", "Lavender", "Sky", "Rose", "Gold"],
  font: ["Text size", "Default", "Small", "Large"],
  reading: ["Chat width", "Default", "Narrow", "Wide"],
  spacing: ["Spacing", "Comfortable", "Compact"],
  motion: ["Motion", "System", "Reduced"],
  energy: ["Fireside power", "Automatic", "Saver", "Full"],
  personality: [
    "Keeper personality",
    "Classic",
    "Mentor",
    "Storyteller",
    "Pragmatist",
  ],
  outfit: ["Keeper outfit", "Classic", "Ranger", "Navigator", "Scholar"],
  camp: ["Campsite", "Classic", "Aurora", "Lanterns"],
  replies: ["Default replies", "Classic", "Brief", "Balanced", "Detailed"],
  start: ["Open on startup", "Chat", "Home"],
  order: [
    "Sidebar order",
    "Projects first",
    "Canvas first",
    "Studio first",
    "Library first",
  ],
  commands: ["Command palette shortcut", "K", "J", "P"],
  create: ["New chat shortcut", "N", "B", "Y"],
};
type Key = keyof typeof choices;
export const keys = Object.keys(choices) as Key[];
export function preference(k: Key) {
  const value = localStorage.getItem("appearance." + k) ?? "";
  return choices[k].slice(1).includes(value) ? value : choices[k][1];
}
export function appearance() {
  const root = document.documentElement;
  for (const k of keys) root.dataset[k] = preference(k);
  root.dataset.light = String(
    preference("theme") === "Light" ||
      (preference("theme") === "System" &&
        matchMedia("(prefers-color-scheme: light)").matches),
  );
  root.style.setProperty(
    "--sidebar-size",
    Math.min(
      390,
      Math.max(220, Number(localStorage.getItem("side.width")) || 256),
    ) + "px",
  );
  window.dispatchEvent(new Event("appearance"));
}

// Only fixed, local text may become part of a chat prompt.
export function keeperStyle(personality: string) {
  switch (personality) {
    case "Mentor":
      return "\nTeach patiently. Explain the key idea with a concrete example when useful.";
    case "Storyteller":
      return "\nUse vivid, conversational language. Keep invented details out of factual answers.";
    case "Pragmatist":
      return "\nLead with the practical answer, then give the next actionable step and its tradeoffs.";
    default:
      return "";
  }
}

export function keeperDefaults(
  current: { style?: string; length?: string } | undefined,
  spoken: boolean,
) {
  const personality = current?.style
    ? ""
    : keeperStyle(preference("personality"));
  // The per-chat “Model default” option explicitly stores the empty string.
  if (current?.length !== undefined || spoken) return personality;
  const length = preference("replies");
  return (
    personality + (length === "Classic" ? "" : "\nResponse length: " + length)
  );
}

const keeperKeys = ["personality", "outfit", "camp", "replies"] as const;
// Parse explicit composer commands only. Never treat model output as a setting.
export function keeperCommand(text: string) {
  if (!/^\s*\/keeper(?:\s|$)/i.test(text)) return;
  if (text.length > 128 || /[\r\n]/.test(text))
    return { hint: "Use one Keeper setting per message." };
  const [, field, value, extra] = text.trim().toLowerCase().split(/\s+/, 4);
  const key = keeperKeys.find((k) => k === field);
  if (!key)
    return {
      hint:
        "Try /keeper outfit Ranger or choose " + keeperKeys.join(", ") + ".",
    };
  const options = choices[key].slice(1);
  const option = !extra && options.find((v) => v.toLowerCase() === value);
  if (!option) return { hint: "/keeper " + key + " · " + options.join(", ") };
  return {
    key,
    value: option,
    hint: choices[key][0] + " · " + option + " saved on this device.",
  };
}
