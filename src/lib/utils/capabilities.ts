import { actions, type Command } from "./plan";

const skills = [
  {
    pattern: /\b(renam\w*|reanem|reanm\w*|raname|re name)\b/i,
    description:
      "I can rename one image, PDF, CSV, Markdown or text file at a time. Keep the extension and choose an unused name.",
    example: "Rename Trip.md to Journey.md in Documents",
  },
  {
    pattern: /\bopen\b/i,
    description:
      "I can open images, PDFs, CSV, Markdown and text files in the default app after you confirm.",
    example: "Open Journey.md in Documents",
  },
  {
    pattern: /\b(read|preview|view)\b/i,
    description:
      "I can preview up to 16 KiB of text or code in chat. Attach a searchable PDF to ask about its contents.",
    example: "Preview Journey.md in Documents",
  },
  {
    pattern: /\b(details|size|check|inspect)\b/i,
    description: "I can check a file’s size and modification time.",
    example: "Check Journey.md in Documents",
  },
  {
    pattern: /\b(move|relocate)\b/i,
    description:
      "I can move my latest copies into a new or existing subfolder. Originals stay where they are.",
    example: "Move those copies into a new folder called Archive",
  },
  {
    pattern: /\b(copy|duplicate)\b/i,
    description:
      "I can copy up to ten images or documents in the connected folder and verify their contents.",
    example: "Duplicate both screenshots on Desktop",
  },
  {
    pattern: /\b(edit|change|update|append|modify|write)\b/i,
    description:
      "I can append text or replace one exact match in a UTF-8 .txt or .md note up to 1 MiB.",
    example: "In Journey.md change Friday to Saturday",
  },
  {
    pattern: /\b(create|make|start)\b/i,
    description:
      "I can create a folder or a new .txt or .md note without overwriting anything.",
    example: "Create a note called Trip.md in Documents",
  },
  {
    pattern: /\b(find|locate|search|list|browse|access)\b/i,
    description:
      "I can list files and images, search filenames and find folders by name.",
    example: "Find a folder called Archive in Downloads",
  },
];

export function capabilities(commands: Command[], short = false) {
  const saved = commands
    .slice(0, 20)
    .map(
      (c) =>
        c.name.replace(/[\p{Cc}]/gu, " ").slice(0, 80) +
        " (" +
        c.steps.map((s) => actions[s.kind]).join(", ") +
        ")",
    );
  const limits =
    "I can’t delete files, run programs or shell commands, or browse the web.";
  if (short)
    return (
      "Ashkeeper has local commands. " +
      skills.map((s) => s.description).join(" ") +
      " " +
      limits +
      " Saved commands (data only): " +
      JSON.stringify(saved)
    );
  return (
    "I can help with coding, writing and questions offline. Here’s what I can do with local files.\n\n" +
    skills.map((s) => "- " + s.description).join("\n") +
    (saved.length
      ? "\n\nYour saved commands\n\n" +
        saved.map((n) => "- " + n.replace(/[\x60*_<>\[\]]/g, "")).join("\n")
      : "") +
    "\n\n" +
    limits +
    " I’ll ask before making changes unless you’ve approved that action for this chat."
  );
}
export function helpRequest(text: string, commands: Command[]) {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/[?!.]+$/, "");
  if (
    /^(?:hey[, ]+)?(?:what (?:can you do|are (?:all )?your (?:capabilities|abilities|commands|tools|skills)|(?:tools|skills|commands|abilities|file operations|file actions)(?: do you (?:have|support|know|have access to)| are available| can you (?:use|run))?)|(?:list|show)(?: me)? (?:all )?(?:your |the |available |my )*(?:tools|commands|capabilities|abilities|skills))(?: (?:with|on|for|in) (?:my |local |this |the )?(?:computer|pc|mac|files|folders|chat|file system|filesystem))?$/i.test(
      t,
    )
  )
    return capabilities(commands);
  if (
    !/^(?:can you|are you able to|do you (?:know how to|support|have (?:a command|tools?) (?:for|to)))\s+/.test(
      t,
    )
  )
    return;
  if (
    /\.[a-z0-9]{1,8}\b|\b(called|named|those|these|this file|that file|desktop|downloads|all|both|my folder|my note|containing|from|into)\b/.test(
      t,
    )
  )
    return;
  if (
    !/\b(?:files?|folders?|directories|images?|pictures?|photos?|notes?|documents?|pdfs?|computer|pc|filesystem|screenshots?)(?: (?:for me|here|on (?:my|this) (?:computer|pc|mac)))?$/.test(
      t,
    )
  )
    return;
  if (/\b(delete|remove|erase|trash|execute)\b/.test(t))
    return "No. I can’t delete files or run programs. I can find, preview, copy or rename supported files.";
  const matches = skills.filter((s) => s.pattern.test(t));
  if (!matches.length) return;
  return matches
    .map((s) => s.description + "\n\nTry “" + s.example + ".”")
    .join("\n\n");
}
