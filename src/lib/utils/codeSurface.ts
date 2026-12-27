import { hiddenCode } from "./codeSource";

// Small subset of Babel's module syntax. Do not retain, print or serialize
// the AST. Unsupported declarations are omitted from this advisory comparison.
export type Statement = {
  type: string;
  source?: { value: string };
  specifiers?: { exported?: { name?: string; value?: string } }[];
  declaration?: Statement;
  id?: { name?: string };
  declarations?: { id?: { name?: string } }[];
};

export function moduleSurface(body: Statement[]) {
  const exports = new Set<string>(),
    imports = new Set<string>();
  for (const item of body) {
    if (item.source) imports.add(item.source.value);
    if (item.type === "ExportDefaultDeclaration") exports.add("default");
    if (item.type !== "ExportNamedDeclaration") continue;
    const declaration = item.declaration;
    if (declaration?.id?.name) exports.add(declaration.id.name);
    for (const entry of declaration?.declarations ?? []) {
      if (entry.id?.name) exports.add(entry.id.name);
    }
    for (const { exported } of item.specifiers ?? []) {
      const name = exported?.name ?? exported?.value;
      if (name) exports.add(name);
    }
  }
  return { exports, imports };
}
type Surface = ReturnType<typeof moduleSurface>;
export function compareSurface(before?: Surface, after?: Surface) {
  const notes: string[] = [];
  if (!before || !after) return notes;
  function difference(label: string, a: Set<string>, b: Set<string>) {
    const changed = [...a].filter((item) => !b.has(item));
    if (!changed.length) return;
    const examples = changed
      .slice(0, 4)
      .map((text) =>
        hiddenCode.test(text) || /[\n\r\t]/.test(text)
          ? "(hidden characters)"
          : text.slice(0, 80),
      );
    notes.push(label + " (" + changed.length + ") · " + examples.join(", "));
  }
  difference("Removed exports", before.exports, after.exports);
  difference("Added exports", after.exports, before.exports);
  difference("New module references", after.imports, before.imports);
  difference("Removed module references", before.imports, after.imports);
  return notes;
}
