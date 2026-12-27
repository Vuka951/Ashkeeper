import template from "./adventurePlayer.html?raw";
import type { LinkedMedia, MediaLink } from "./adventureMedia";

type Turn = {
  action: string;
  reply: string;
  scene: string;
  travel?: { to: string; returning: boolean };
  before?: Pick<
    AdventureSlot,
    "hero" | "inventory" | "quests" | "rules" | "recap"
  >;
};
export type AdventureSlot = {
  name: string;
  hero: string;
  place: string;
  inventory: string;
  quests: string;
  rules: string;
  recap: string;
  log: Turn[];
};
export type Place = LinkedMedia & {
  description: string;
  type: string;
  links: string[];
  dialogue?: string;
  state?: string;
  detail?: string;
  notes?: string;
  fields?: Record<string, string>;
  pins?: { x: number; y: number; target: string }[];
};
export function visiblePin(pin: { x: number; y: number }, fog?: number[]) {
  return (
    Number.isFinite(pin.x) &&
    Number.isFinite(pin.y) &&
    pin.x >= 0 &&
    pin.x < 100 &&
    pin.y >= 0 &&
    pin.y < 100 &&
    !fog?.includes(Math.floor(pin.y / 10) * 10 + Math.floor(pin.x / 10))
  );
}

export function playerSession(slot: AdventureSlot) {
  // Never spread workspace records into a player file. Imported adventures can
  // carry extra metadata even when the editor only displays these fields.
  const { name, hero, place, inventory, quests, rules, recap } = slot;
  return {
    name,
    hero,
    place,
    inventory,
    quests,
    rules,
    recap,
    log: slot.log.map(({ action, reply, scene }) => ({ action, reply, scene })),
  };
}
export function playerWorld(
  entries: Place[],
  seen: Set<string>,
  media: MediaLink[],
) {
  const visible = entries.filter((item) => seen.has(item.id));
  const ids = new Set(visible.map((item) => item.id));
  return visible.map((entry) => {
    const { id, name, type, description, dialogue } = entry;
    const pins = (entry.pins ?? [])
      .filter((pin) => ids.has(pin.target) && visiblePin(pin, entry.fog))
      .map(({ x, y, target }) => ({ x, y, target }));
    const assets = media
      .filter(
        (m) =>
          m.entry === id &&
          m.file &&
          /^(?:art\/scene-\d+\.png|audio\/track-\d+\.wav)$/.test(m.file),
      )
      .map(({ role, file }) => ({ role, file }));
    return {
      id,
      name,
      type,
      description,
      dialogue,
      pins,
      links: entry.links.filter((link) => ids.has(link)),
      assets,
      cueCount: entry.cues?.length ?? 0,
    };
  });
}
export function gmRecords(entries: Place[]) {
  return entries.map(
    ({ id, name, type, detail, state, notes, fields, pins, fog }) => ({
      id,
      name,
      type,
      detail,
      state,
      notes,
      fields,
      pins,
      fog,
    }),
  );
}
export function playerPage(
  slot: AdventureSlot,
  world: ReturnType<typeof playerWorld>,
) {
  const data = JSON.stringify({ slot: playerSession(slot), world })
    .replaceAll("<", "\\u003c")
    .replaceAll("&", "\\u0026");
  // Callback replacement prevents dollar sequences inside user text from
  // being interpreted as String.replace substitution tokens.
  return template.replace("__ADVENTURE__", () => data);
}
