import { codeLines, type Source } from "./codeSource";
import { readEdits, EditProblem, type Edit } from "./codeEdits";

export function checkEdits(file: Source, edits: Edit[]) {
  const source = codeLines(file);
  if (!source.lines) throw new EditProblem(source.error);
  const { lines, eol } = source;
  const seen = new Set<number>();
  const warnings = new Set<string>();
  const checks = ["Exact line matches", "No new conflict markers"];
  for (const { line, before, after } of edits) {
    if (seen.has(line) || lines[line - 1] !== before)
      throw new EditProblem("The source changed. Reopen this file.");
    seen.add(line);
    if (/^\s*(?:<{7}|>{7}|={7})(?:\s|$)/m.test(after))
      throw new EditProblem("Remove conflict markers on line " + line + ".");
    if (!/\.md$/i.test(file.name) && /^\s*```/m.test(after))
      throw new EditProblem("Remove Markdown fences from the replacement.");
    if (/\b(?:TODO|FIXME|placeholder)\b/i.test(after))
      warnings.add("Check for unfinished code.");
    if (/\S[ \t]+$/m.test(after)) warnings.add("Check trailing whitespace.");
    if (
      /\.py$/i.test(file.name) &&
      before.match(/^\s*/)?.[0] !== after.match(/^\s*/)?.[0]
    )
      warnings.add("Check the changed Python indentation.");
    lines[line - 1] = after.replaceAll("\n", eol);
  }
  const text = lines.join(eol);
  if (!text.trim() || text === file.text)
    throw new EditProblem("The revised source is empty or unchanged.");
  const updated = codeLines({ ...file, text });
  if (!updated.lines) throw new EditProblem(updated.error);
  if (/\.json$/i.test(file.name)) {
    try {
      JSON.parse(text);
    } catch {
      throw new EditProblem(
        "The revised JSON cannot be parsed. Check commas, quotes and brackets.",
      );
    }
    checks.push("Full JSON parses");
  }
  return { text, checks, warnings: [...warnings] };
}
export function reviewEdits(file: Source, edits: Edit[]) {
  try {
    if (!edits.length) return { error: "Select at least one change." };
    const selected = readEdits(
      JSON.stringify({ edits }),
      edits.map((e) => [e.line, e.before]),
    );
    return { result: { ...checkEdits(file, selected), selected } };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Could not check the changes.",
    };
  }
}
