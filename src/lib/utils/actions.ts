import { discussionOnly } from "./intent";
import { atlasOptions, atlasRecipe } from "./atlas";
import { requiresLayout } from "./visualIntent";
import { buildingGrounds } from "./buildings";
import { steps, type Task } from "./plan";
import { networkFor, features, type MapRecipe } from "./maps";
import { afterBranch, editFixture } from "./mapFixtures";
import type { Cinder } from "../types/chat";
export type MediaSearch = {
  kind: "search";
  scope: boolean;
  favourites: boolean;
  media: "canvas" | "studio" | "both";
  terms: string[];
  workspace: boolean;
};
export type ChatAction =
  | { kind: "plan"; tasks: Task[] }
  | MediaSearch
  | { kind: "suggest"; request: string }
  | MapRecipe
  | { kind: "assistant"; profile: Cinder }
  | { kind: "use"; name: string }
  | { kind: "project"; name: string };
function clean(s: string) {
  return s.trim().replace(/^["“]|["”]$/g, "");
}
// Match only a direct request submitted in the composer. Never parse generated replies.
export function chatAction(text: string): ChatAction | undefined {
  if (/^\/do\s+/i.test(text.trim()))
    return { kind: "suggest", request: text.trim().slice(4).trim() };
  if (discussionOnly(text)) return;
  const tasks = steps(text);
  if (tasks) return { kind: "plan", tasks };
  if (
    /^\s*(?:generate|create|draw|make|build)\b/i.test(text) &&
    /\b(?:map|battlemap|layout)\b/i.test(text) &&
    atlasOptions(text) &&
    requiresLayout(text) &&
    !/(?:story|description|prompt|code|script|poem)\b/i.test(text)
  )
    return mapRequest(text);
  const q = text
    .trim()
    .replace(/[.!?]$/, "")
    .replace(/^(?:(?:can|could|would) you )?(?:please )?/i, "");
  if (
    /^(?:show|pin|open|keep) (?:the |my )?(?:project )?workspace (?:beside|next to|alongside) (?:the )?chat$/i.test(
      q,
    )
  )
    return workspaceSearch();
  if (
    /^(?:find|show|search|list|look up)\b/i.test(q) &&
    !/\b(?:desktop|downloads|finder|hard drive|file system|filesystem|folders?|directories|directory|external drive|my computer|my mac)\b|(?:^|\s)(?:~?\/|[A-Za-z]:[\\/])/i.test(
      q,
    ) &&
    /\b(?:maps?|artwork|images?|pictures?|music|audio|tracks?|sounds?|recordings?|favo[u]?rites?|canvas|studio)\b/i.test(
      q,
    )
  ) {
    const audio =
      /\b(?:studio|music|audio|tracks?|sounds?|recordings?)\b/i.test(q);
    const image = /\b(?:maps?|artwork|images?|pictures?|canvas)\b/i.test(q);
    const terms = (q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      .filter(
        (w) =>
          !/^(?:find|search|look|up|show|list|me|my|a|an|the|of|all|only|previous|old|past|saved|recent|last|from|for|and|in|this|current|project|favourites?|favorites?|artwork|pictures?|images?|audio|tracks?|recordings?|canvas|studio|that|are|with|please)$/.test(
            w,
          ),
      )
      .map((w) => (w === "maps" ? "map" : /^sounds?$/.test(w) ? "sfx" : w));
    return {
      kind: "search",
      workspace: false,
      terms,
      scope: /\b(?:this|current|my) project\b/i.test(q),
      favourites: /\bfavou?rites?\b/i.test(q),
      media: image === audio ? "both" : audio ? "studio" : "canvas",
    };
  }
  const use = q.match(
    /^(?:use|switch to) (?:the |my )?(?:assistant|cinder) (.+)$/i,
  );
  if (use) return { kind: "use", name: clean(use[1]) };
  const assistant = q.match(
    /^(?:create|make|build|set up) (?:me )?(?:an? |my )?(?:new )?(?:assistant|cinder)(?: (?:that |who |to |for )?(.+))?$/i,
  );
  if (assistant) {
    const named = q.match(
      /(?:assistant|cinder) (?:called|named) (.+?)(?: (?:that|who|to|for) (.+))?$/i,
    );
    const task = (named ? (named[2] ?? "") : (assistant[1] ?? "")).replace(
      /^helps me /i,
      "help me ",
    );
    const short = task.replace(/^help me /i, "").replace(/^write /i, "");
    const name = named
      ? clean(named[1])
      : short
        ? short[0].toUpperCase() + short.slice(1) + " assistant"
        : "";
    return {
      kind: "assistant",
      profile: {
        name: name.slice(0, 48),
        instruction: task
          ? (
              "Your job is to " +
              task +
              ". Ask for missing details when needed. Give concrete examples and respect my constraints."
            ).slice(0, 1600)
          : "",
      },
    };
  }
  const project = q.match(
    /^(?:create|make|start|set up) (?:me )?(?:a |my )?(?:new )?project(?: (?:called |named |for (?:my |a )?)?(.+))?$/i,
  );
  if (project)
    return { kind: "project", name: clean(project[1] ?? "").slice(0, 70) };
  if (
    /^(?:draw|make|generate|build|create|render|paint)\b/i.test(q) &&
    /\b(?:battle ?map|map|corr?idor|cave path|forest (?:path|trail)|t[- ]junction|t[- ]shaped path)\b/i.test(
      q,
    ) &&
    /\b(?:cave|mine|lava|cavern|basalt|dungeon|forest|woods|woodland|sci[- ]?fi|facility|corr?idor|t[- ]junction|top[- ]down|battle ?map)\b/i.test(
      q,
    ) &&
    !/\b(?:story|description|prompt|code|script|poem)\b/i.test(q)
  ) {
    return mapRequest(q);
  }
}
export function mapRequest(q: string, fallbackSeed?: number): MapRecipe {
  const area = atlasOptions(q);
  if (area && requiresLayout(q)) {
    const specified = q.match(/\bseed\s*[:=]?\s*(\d{1,10})\b/i)?.[1];
    const seed =
      specified === undefined
        ? (fallbackSeed ?? Math.floor(Math.random() * 2147483647))
        : Number(specified) & 2147483647;
    return {
      ...atlasRecipe(area, seed),
      grid: /\bgrid\b/i.test(q) && !/\b(no|without) (a )?grid\b/i.test(q),
    };
  }
  const [layout, ...changes] = q.split(
    /(?:[.,;]\s*(?:then\s+)?|\s+(?:and(?: then)?|then)\s+)(?=(?:put|add|place|connect)\b)/i,
  );
  if (changes.length && changes.length <= 12) {
    // Count rooms and junctions in the layout only. A placement may refer to a
    // room several times. Apply the whole chain or leave it to the designer.
    let recipe: MapRecipe | null | undefined = basicMap(layout);
    let prior: MapRecipe | undefined;
    for (const change of changes) {
      const current: MapRecipe = recipe;
      recipe = editFixture(
        current,
        afterBranch(change.trim(), prior, current).toLowerCase(),
        features,
      );
      prior = current;
      if (!recipe) break;
    }
    if (recipe) return { ...recipe, lock: true };
  }
  return basicMap(q);
}
function basicMap(q: string): MapRecipe {
  const network = networkFor(q);
  const wants = (term: string) => {
    let enabled = false;
    for (const part of q
      .toLowerCase()
      .split(/[,.;]|\b(?:but|with|include|add)\b/)) {
      if (part.includes(term))
        enabled =
          !/\b(?:no|not|without|exclude|except|remove|omit|avoid|never)\b/.test(
            part.slice(0, part.indexOf(term)),
          );
    }
    return enabled;
  };
  return {
    kind: "map",
    network,
    marks: buildingGrounds(q, network),
    lake: wants("lake"),
    mushrooms: wants("mushroom"),
    curved: /curved|winding/i.test(q),
    theme:
      [
        ["spaceship", "Spaceship"],
        ["pirate ship", "Pirate ship"],
        ["castle", "Castle interior"],
        ["tavern|inn\\b", "Tavern"],
        ["sewer", "Sewer"],
        ["village|town", "Village"],
        ["swamp", "Swamp"],
        ["desert", "Desert ruins"],
        ["snow", "Snow pass"],
        ["temple", "Temple"],
        ["catacomb|crypt", "Crypt"],
        ["underwater", "Underwater cave"],
        ["office|modern", "Modern office"],
        ["house|mansion|home|\\bbuilding\\b", "House"],
        ["neon|cyberpunk", "Neon city"],
      ].find(([pattern]) => new RegExp(pattern, "i").test(q))?.[1] ??
      (/lava/i.test(q)
        ? "Lava cavern"
        : /ice cave/i.test(q)
          ? "Ice cave"
          : /mine/i.test(q)
            ? "Dwarven mine"
            : /forest|wood/i.test(q)
              ? "Forest trail"
              : /sci[- ]?fi|facility/i.test(q)
                ? "Research facility"
                : /dungeon|stone/i.test(q)
                  ? "Stone dungeon"
                  : "Basalt cave"),
    layout: network
      ? "Connected"
      : /\bt[- ](?:junction|shaped?)|three[- ]way|\b(?:forming|like|in) (?:a )?t\b|\ba t$/i.test(
            q,
          )
        ? "T junction"
        : /crossroad|four[- ]way/i.test(q)
          ? "Crossroads"
          : /bend|corner/i.test(q)
            ? "Bend"
            : /winding|curved/i.test(q)
              ? "Winding path"
              : /\b(?:chamber|room)s?\b/i.test(q)
                ? "Chamber"
                : /floor plan/i.test(q)
                  ? "Floor plan"
                  : "Straight",
    grid: wants("grid"),
    width: /narrow/i.test(q) ? 12 : /wide/i.test(q) ? 26 : 18,
  };
}

export function workspaceSearch(): MediaSearch {
  return {
    kind: "search",
    terms: [],
    scope: true,
    workspace: true,
    media: "both",
    favourites: false,
  };
}
export function matchesMedia(
  search: MediaSearch,
  description: string,
  favourite: boolean,
  linked: boolean,
) {
  if ((search.scope && !linked) || (search.favourites && !favourite))
    return false;
  const text = description.toLowerCase();
  return search.terms.every((term) => text.includes(term));
}
