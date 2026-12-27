import type { AdventureSlot } from "./portableAdventure";

// Snapshot only the fields needed to rewind play. The player export's
// explicit allowlist keeps historical inventories and recaps out of shared ZIPs.
export function recordTurn(
  slot: AdventureSlot,
  scene: string,
  action: string,
  reply: string,
) {
  const { hero, inventory, quests, rules, recap } = slot;
  return [
    ...slot.log,
    { scene, action, reply, before: { hero, inventory, quests, rules, recap } },
  ];
}

export function branchStory(
  slot: AdventureSlot,
  count: number,
  place: string,
): AdventureSlot {
  const turn = slot.log[count];
  const before = turn?.before;
  const snapshot =
    before &&
    [
      before.hero,
      before.inventory,
      before.quests,
      before.rules,
      before.recap,
    ].every((field) => typeof field === "string")
      ? before
      : undefined;
  return {
    ...slot,
    name: slot.name + " · " + count,
    place: turn?.scene ?? place,
    log: slot.log.slice(0, count),
    hero: snapshot?.hero ?? slot.hero,
    inventory: snapshot?.inventory ?? slot.inventory,
    quests: snapshot?.quests ?? slot.quests,
    rules: snapshot?.rules ?? slot.rules,
    recap: snapshot?.recap ?? (turn ? "" : slot.recap),
  };
}
