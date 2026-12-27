import {
  visiblePin,
  type AdventureSlot,
  type Place,
} from "./portableAdventure";

// Snapshot only the fields needed to rewind play. The player export's
// explicit allowlist keeps historical inventories and recaps out of shared ZIPs.
export function recordTurn(
  slot: AdventureSlot,
  scene: string,
  action: string,
  reply: string,
  travel?: { to: string; returning: boolean },
) {
  const { hero, inventory, quests, rules, recap } = slot;
  return [
    ...slot.log,
    {
      scene,
      action,
      reply,
      travel,
      before: { hero, inventory, quests, rules, recap },
    },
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

export function reachable(place: Place) {
  const ids = new Set(place.links);
  for (const pin of place.pins ?? []) {
    if (visiblePin(pin, place.fog)) ids.add(pin.target);
  }
  ids.delete(place.id);
  return ids;
}

// Rebuild the trail from travel events so saving, restoring and branching
// a journal cannot leave a separate navigation stack out of sync.
export function previousPlace(log: AdventureSlot["log"], place: string) {
  let skipped = 0;
  let at = place;
  for (let i = log.length - 1; i >= 0; i--) {
    const { scene, travel } = log[i];
    if (!travel) {
      if (scene !== at) break;
      continue;
    }
    if (travel.to !== at) break;
    if (travel.returning) skipped++;
    else if (skipped) skipped--;
    else return scene;
    at = scene;
  }
}
