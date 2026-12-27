export type Hunk = {
  from: number;
  removed: number;
  to: number;
  added: number;
  rows: string[];
  oldBare?: boolean;
  newBare?: boolean;
};
export type FilePatch = {
  name: string;
  hunks: Hunk[];
  ins: number;
  del: number;
};

function readName(header: string) {
  const name = header.slice(4).split("\t")[0];
  if (
    name.length > 280 ||
    /[\x00-\x1f\x7f-\x9f\\:"\u061c\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/.test(
      name,
    ) ||
    name.split("/").some((part) => !part || part === "." || part === "..")
  )
    throw Error("Choose ordinary relative filenames for review.");
  return name;
}

// A bounded subset of unified diffs. No file names are resolved on disk.
export function parsePatch(text: string): FilePatch[] {
  if (text.length > 500000 || /\x00|\r(?!\n)/.test(text))
    throw Error("Choose a plain unified diff under 500,000 characters.");
  const lines = text.replaceAll("\r\n", "\n").split("\n", 12001);
  if (
    lines.length > 12000 ||
    lines.some((line) => line.length > (line.startsWith(" ") ? 240002 : 5000))
  )
    throw Error("Split the diff into shorter files or lines.");
  let i = 0,
    total = 0;
  const files: FilePatch[] = [];
  while (i < lines.length) {
    const line = lines[i++];
    if (!line || line.startsWith("diff --git ") || line.startsWith("index "))
      continue;
    if (!line.startsWith("--- ") || !lines[i]?.startsWith("+++ "))
      throw Error("Expected a text diff for an existing file.");
    const before = readName(line),
      after = readName(lines[i++]);
    const name =
      before === after
        ? after
        : before.startsWith("a/") && after === "b/" + before.slice(2)
          ? after.slice(2)
          : "";
    if (!name || files.some((f) => f.name === name))
      throw Error("Choose one change per file without renames.");
    if (files.length === 32) throw Error("Review up to 32 files at once.");
    const file: FilePatch = { name, hunks: [], ins: 0, del: 0 };
    let previous = 0;
    while (lines[i]?.startsWith("@@")) {
      if (++total > 128)
        throw Error("Split the diff into at most 128 sections.");
      const header = lines[i++].match(
        /^@@ -(\d{1,8})(?:,(\d{1,8}))? \+(\d{1,8})(?:,(\d{1,8}))? @@(?: .*)?$/,
      );
      if (!header) throw Error("Invalid section header.");
      const from = Number(header[1]),
        removed = Number(header[2] ?? 1),
        to = Number(header[3]),
        added = Number(header[4] ?? 1);
      const start = from - Number(removed > 0);
      if (
        start < previous ||
        start + file.ins - file.del !== to - Number(added > 0) ||
        removed + added === 0
      )
        throw Error("Section positions do not agree.");
      if (file.hunks.at(-1)?.oldBare || file.hunks.at(-1)?.newBare)
        throw Error("Section follows the end of the file.");
      const rows: string[] = [];
      let oldBare = false,
        newBare = false;
      let a = removed,
        b = added,
        changes = 0;
      while (a > 0 || b > 0) {
        const row = lines[i++];
        if (!row || !" +-".includes(row[0]))
          throw Error("Incomplete section or unsupported newline marker.");
        if (row[0] !== "+") a--;
        if (row[0] !== "-") b--;
        if (a < 0 || b < 0) throw Error("Unexpected section length.");
        if (row[0] === "+") {
          file.ins++;
          changes++;
        }
        if (row[0] === "-") {
          file.del++;
          changes++;
        }
        rows.push(row);
        if (lines[i] === "\\ No newline at end of file") {
          if (row[0] !== "+") {
            if (a !== 0) throw Error("Unexpected end of original.");
            oldBare = true;
          }
          if (row[0] !== "-") {
            if (b !== 0) throw Error("Unexpected end of replacement.");
            newBare = true;
          }
          i++;
        }
      }
      if (!changes) throw Error("Each section must include a change.");
      file.hunks.push({ from, removed, to, added, rows, oldBare, newBare });
      previous = start + removed;
    }
    if (!file.hunks.length) throw Error("Missing changed lines.");
    files.push(file);
  }
  if (!files.length) throw Error("No changes to review.");
  return files;
}

export function numberedRows(hunk: Hunk, changesOnly = false) {
  let before = hunk.from,
    after = hunk.to;
  const rows: string[] = [];
  for (const text of hunk.rows) {
    const old = text.startsWith("+") ? "" : String(before++);
    const next = text.startsWith("-") ? "" : String(after++);
    if (!changesOnly || text[0] !== " ")
      rows.push(old.padStart(5) + " " + next.padStart(5) + "  " + text);
  }
  return rows.join("\n");
}
