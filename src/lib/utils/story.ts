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

// Use only player-facing material. Reserve the hero and current action first,
// then add earlier visits to this scene even when a long trip separates them.
export function storyEvidence(
  slot: AdventureSlot,
  place: Place,
  cast: Place[],
  action: string,
) {
  const hero = cast.find((e) => e.id === slot.hero);
  const describe = (e: Place) => ({
    name: e.name.slice(0, 100),
    type: e.type.slice(0, 40),
    description: e.description.slice(0, 180),
    dialogue: e.dialogue?.slice(0, 140),
  });
  const scene = {
    location: {
      ...describe(place),
      description: place.description.slice(0, 800),
    },
    hero: hero ? describe(hero) : undefined,
    nearby: cast
      .filter((e) => e.id !== slot.hero && e.id !== place.id)
      .slice(0, 5)
      .map(describe),
    inventory: slot.inventory.slice(0, 400),
    quests: slot.quests.slice(0, 400),
    rules: slot.rules.slice(0, 400),
    previous: slot.recap.slice(-900),
    lastVisit: "",
    recent: [] as string[],
    action: action.slice(0, 600),
  };
  for (let i = slot.log.length - 1; i >= 0; i--) {
    const turn = slot.log[i];
    if (scene.recent.length >= 4 && turn.scene !== place.id) continue;
    const note = turn.action.slice(0, 240) + "\n" + turn.reply.slice(-500);
    if (scene.recent.length < 4) scene.recent.unshift(note);
    else if (turn.scene === place.id) {
      scene.lastVisit = note;
      break;
    }
  }
  // infer() clips oversized input from the left. Keep complete JSON even
  // with escaped characters and long repeated dialogue in imported records.
  let data = JSON.stringify(scene);
  while (data.length > 8500) {
    if (scene.nearby.length) scene.nearby.pop();
    else if (scene.recent.length > 1) scene.recent.shift();
    else if (scene.previous) scene.previous = "";
    else if (scene.lastVisit) scene.lastVisit = "";
    else if (scene.recent.length) scene.recent.shift();
    else
      throw Error("Shorten the scene or action before asking for narration.");
    data = JSON.stringify(scene);
  }
  return data;
}
