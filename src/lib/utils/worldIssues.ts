import type { Entry } from "../../components/projects/World";
import { visiblePin } from "./portableAdventure";

// Check the current branch only. Report problems without silently changing
// imported links, names or coordinates the author might want to repair.
export function worldIssues(entries: Entry[]) {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const names = new Map<string, number>();
  const label = (e: Entry) =>
    e.type + "\n" + e.name.normalize("NFC").trim().toLowerCase();
  for (const e of entries) {
    const key = label(e);
    names.set(key, (names.get(key) ?? 0) + 1);
  }
  const cycles = new Set<string>();
  const checked = new Set<string>();
  for (const e of entries) {
    let next: Entry | undefined = e;
    const chain = new Map<string, number>();
    while (next && !checked.has(next.id)) {
      const start = chain.get(next.id);
      if (start != null) {
        for (const [id, i] of chain) if (i >= start) cycles.add(id);
        break;
      }
      chain.set(next.id, chain.size);
      next = next.parent ? byId.get(next.parent) : undefined;
    }
    for (const id of chain.keys()) checked.add(id);
  }
  const issues: { entry: Entry; reasons: string[]; repair: Partial<Entry> }[] =
    [];
  for (const entry of entries) {
    const reasons: string[] = [];
    if (!entry.name.trim()) reasons.push("Missing name");
    else if ((names.get(label(entry)) ?? 0) > 1) reasons.push("Duplicate name");
    if (cycles.has(entry.id)) reasons.push("Location loop");
    const repair: Partial<Entry> = {};
    if (
      entry.parent &&
      !["Location", "Map"].includes(byId.get(entry.parent)?.type ?? "")
    ) {
      reasons.push("Missing location");
      repair.parent = undefined;
    }
    const links = entry.links.filter((target) => byId.has(target));
    if (links.length !== entry.links.length) {
      reasons.push("Broken link");
      repair.links = links;
    }
    const parents = entry.parents?.filter(
      (target) => byId.get(target)?.type === "Character" && target !== entry.id,
    );
    if (parents?.length !== entry.parents?.length) {
      reasons.push("Invalid parent");
      repair.parents = parents;
    }
    const pins = entry.pins.filter(
      (pin) => visiblePin(pin) && byId.has(pin.target),
    );
    if (pins.length !== entry.pins.length) {
      reasons.push("Invalid map pin");
      repair.pins = pins;
    }
    if (reasons.length) issues.push({ entry, reasons, repair });
  }
  return issues;
}
