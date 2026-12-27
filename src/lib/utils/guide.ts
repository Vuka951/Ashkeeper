import guide from "../../../docs/guide.txt?raw";
import type { Passage } from "../queries/library";
import type { Panel } from "../types/chat";
import { creationTools, prompt } from "./prompt";

const tools = [
  ["journal", "Journal", /^(?:camp )?journal$/],
  ["workspace", "Workspace", /^(?:project )?work ?space$/],
  ["projects", "Projects", /^projects?$/],
  ["cinders", "Assistants", /^(?:assistants?|cinders?)(?: profiles?)?$/],
  ["canvas", "Canvas", /^canvas$/],
  ["studio", "Studio", /^studio$/],
  ["library", "Library", /^library$/],
  ["models", "Model library", /^(?:models|model library)$/],
  ["guide", "Ashkeeper guide", /^(?:help|guide|docs)$/],
  ["controls", "Model controls", /^model controls$/],
  ["settings", "Settings", /^settings$/],
  ["voice", "Voice", /^voice(?: settings)?$/],
  ["memories", "Memories", /^memories$/],
  ["explore", "Explore", /^explore$/],
] as const satisfies readonly [Panel, string, RegExp][];

// Only a whole, user-typed navigation request can open a panel automatically.
export function openRequest(text: string) {
  const target = text
    .trim()
    .toLowerCase()
    .match(
      /^(?:(?:can|could|would) you )?(?:please )?(?:open|show(?: me)?|go to|take me to) (?:(?:the|my) )?(?:ashkeeper )?([a-z ]+?)(?: please)?[.!?]?$/,
    )?.[1];
  return target && tools.find(([, , pattern]) => pattern.test(target))?.[0];
}

export const overviewQuestion = "What tools can I use in Ashkeeper?";
export function helpQuestion(text: string) {
  const q = text.trim();
  if (/^\/help(?:\s|$)/i.test(q)) return q.slice(5).trim() || overviewQuestion;
  if (!/^(?:how|where|what|can|could|does|is there|help me)\b/i.test(q)) return;
  if (
    /\b(?:ashkeeper|ashkeepr|cinders?|paint reference|scene builder|generate (?:music|a song|sound effects)|draft lyrics|resume (?:my |a )?plan)\b/i.test(
      q,
    ) ||
    /^(?:where (?:is|are|can i find)|how (?:can|do) i (?:open|use|find|access|create|make|set up)) (?:the |my |a |an |this )?(?:journal|assistants?|(?:project )?work ?space|canvas|studio|library|top[- ]down map|(?:cave|city|village|wilderness|region|playable) map)[?.! ]*$/i.test(
      q,
    )
  )
    return q;
}

function words(s: string) {
  return new Set(
    s
      .toLowerCase()
      .replace(/work space/g, "workspace")
      .replace(/coridor/g, "corridor")
      .match(/[a-z0-9]+/g)
      ?.filter(
        (w) =>
          w.length > 2 &&
          !/^(?:how|what|where|why|can|could|you|are|the|this|that|does|find|open|use|want|please|for|and|with|from|about|have|app|ashkeeper|ashkeepr|make|create|there|help|your|get|into|using|features?)$/.test(
            w,
          ),
      )
      .map((w) => w.replace(/(?<!s)s$/, "")),
  );
}
const chapters = guide
  .trim()
  .split(/\r?\n\r?\n/)
  .map((text, i) => {
    const name = text.split(/\r?\n/)[0];
    return {
      passage: {
        name,
        text,
        part: i + 1,
        shelf: "Ashkeeper guide",
        page: null,
      },
      title: words(name),
      body: words(text),
    };
  });
export function guideMatches(question: string): Passage[] {
  if (question === overviewQuestion)
    return chapters
      .filter(({ passage }) =>
        ["Finding tools", "Ask Ashkeeper for help"].includes(passage.name),
      )
      .map(({ passage }) => passage);
  const query = words(question);
  if (
    query.has("map") &&
    [
      "city",
      "village",
      "town",
      "wilderness",
      "region",
      "illustrated",
      "playable",
    ].some((w) => query.has(w)) &&
    !query.has("cave")
  ) {
    query.add("illustrated");
    query.add("playable");
  } else if (query.has("map") && !query.has("chat")) {
    query.add("top");
    query.add("down");
  }
  if (query.has("corridor")) query.add("map");
  if (query.has("cinder")) query.add("assistant");
  if (query.has("assistant") && !/create|make|build/i.test(question))
    query.add("profile");
  if (!query.size || /^ask ashkeeper for help$/i.test(question))
    query.add("ask");
  return chapters
    .filter(
      ({ passage, title }) =>
        !["Ask Ashkeeper for help", "Finding tools"].includes(passage.name) ||
        [...query].some((w) => title.has(w)),
    )
    .map(({ passage, title, body }) => ({
      passage,
      score: [...query].reduce(
        (sum, w) => sum + (title.has(w) ? 6 : body.has(w) ? 1 : 0),
        0,
      ),
    }))
    .filter((c) => c.score)
    .sort((a, b) => b.score - a.score)
    .filter((hit, _, ranked) => hit.score > ranked[0].score / 3)
    .slice(0, 3)
    .map((c) => c.passage);
}
export function guideAction(p: Passage) {
  if (p.book || p.shelf !== "Ashkeeper guide") return;
  const destinations: Record<string, Panel> = {
    "Dictation review and corrections": "voice",
    "Voice turn approval and replay speed": "voice",
    "Preview memory and review preferences": "explore",
    "Conversation summaries and excerpts": "explore",
    "Plan a week from chat": "workspace",
    "Import calendar tasks": "workspace",
    "Project tasks and checklists": "workspace",
    "Agenda and prerequisites": "workspace",
    "Keeper personality, outfit and camp": "settings",
    "Repeat a voice reply": "voice",
    "Travel between map pins and rewind": "workspace",
    "Balance vocals and backing": "studio",
    "Combine images and refine masks": "canvas",
    "Create an assistant in chat": "cinders",
    "Generate a map in chat": "canvas",
    "Chat actions and projects": "projects",
    "Search favourites in chat": "canvas",
    "Using assistant profiles": "cinders",
    "Cinders and reasoning": "cinders",
    "Project workspace": "workspace",
    "Local workflows": "workspace",
    "Scene Builder": "workspace",
    "Project relationships": "workspace",
    "Project files and notes": "workspace",
    "Story checkpoints": "workspace",
    "Two displays": "workspace",
    "Projects and the Hearthside example": "projects",
    "Choose models in chat": "models",
    "Illustrated and playable maps": "canvas",
    "Top-down cave maps": "canvas",
    "Drawing connected passages": "canvas",
    "Drawing a reference": "canvas",
    "Canvas and LoRAs": "canvas",
    "Canvas generation settings": "canvas",
    "Perspective and layers": "canvas",
    "Generate music, singing and sound effects": "studio",
    "Editable captions and groups": "canvas",
    "Compare images beside chat": "workspace",
    "Connected map editor": "canvas",
    "Project knowledge and calendars": "workspace",
    "Paint references and masks": "canvas",
    "Audio variations and export": "studio",
    "Studio and audio": "studio",
    "Mix effects": "studio",
    "Mixing tracks": "studio",
    "Library and semantic search": "library",
    "Adding your own books": "library",
    "Folder imports and sources": "library",
    "Voice conversation and dictation": "voice",
    "Personal memories": "memories",
    "Explore and compare": "explore",
    "Ask Ashkeeper for help": "guide",
    "Finding tools": "guide",
    "Choosing model settings": "controls",
  };
  const tool = tools.find(([id]) => id === destinations[p.name]);
  return tool && { panel: tool[0], label: tool[1] };
}
// The local model chooses the overview. Render facts directly so smaller
// models cannot invent installed tools, assets or menu paths.
export function toolOverview(ready: import("./mediaPlan").Catalogue) {
  const { available, missing } = creationTools(ready);
  const models = missing.filter((x) => x !== "songs with vocals");
  return [
    "Ask me to write, code, check selected Library documents or build a map.",
    "Use /calc 15% of 80, attach a CSV to explore records, or attach a .diff to review a patch.",
    available.length ? "**Ready to generate** · " + available.join(", ") : "",
    models.length
      ? "**Check setup** · " +
        models.join(", ") +
        " in Settings → Model library."
      : "",
    ready.song
      ? ""
      : "Songs with vocals require the optional ACE-Step engine and weights. Try /help ACE-Step.",
    "Try “Make a cave map with two T-junctions and a large room”, “Open my workspace” or “Show me the assistants”.",
  ]
    .filter(Boolean)
    .join("\n\n");
}
export function helpPrompt(question: string, passages: Passage[]) {
  const messages = prompt([], question, null, null, passages);
  messages[0].content =
    "Answer questions about Ashkeeper using only the supplied offline handbook excerpts. Start with the shortest direct route. Preserve the exact sequence of button names, including intermediate menus and cite [1], [2] or [3] as appropriate. If the guide does not say, say so. Never claim to have performed actions.";
  return messages;
}
