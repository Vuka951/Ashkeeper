export const choices = {
  theme: ["Theme", "Dark", "Light", "System", "Midnight", "Woodland"],
  accent: ["Accent", "Ember", "Mint", "Lavender", "Sky", "Rose", "Gold"],
  font: ["Text size", "Default", "Small", "Large"],
  reading: ["Chat width", "Default", "Narrow", "Wide"],
  spacing: ["Spacing", "Comfortable", "Compact"],
  motion: ["Motion", "System", "Reduced"],
  energy: ["Fireside power", "Automatic", "Saver", "Full"],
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
