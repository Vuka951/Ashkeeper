import { compareExamples } from "./codeExamples";
import { moduleSurface, compareSurface, type Statement } from "./codeSurface";
import { parsers } from "prettier/plugins/babel";
import type { ParserOptions } from "prettier";
import type { Source } from "./codeSource";

type ParseIssue = {
  reasonCode?: string;
  loc?: { line: number; column: number };
};
type Parsed = { program: { body: Statement[] }; errors?: ParseIssue[] };

function diagnostic(issue: ParseIssue) {
  const { loc, reasonCode } = issue;
  if (!loc || !reasonCode || !/^[a-zA-Z0-9]{1,80}$/.test(reasonCode))
    throw Error("The parser could not inspect this file.");
  const name = reasonCode.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return "Line " + loc.line + ", column " + (loc.column + 1) + " · " + name;
}

// Parse data only. Do not resolve imports, read config files or run plugins
// from attachments. Send back a small diagnostic instead of transferring an AST.
async function parseSource(file: InspectionRequest) {
  const parser = /\.[cm]?tsx?$/i.test(file.name) ? "babel-ts" : "babel";
  let ast: Parsed;
  try {
    ast = await parsers[parser].parse(file.text, {
      parser,
      filepath: file.name,
    } as ParserOptions);
  } catch (e) {
    return { issue: diagnostic((e as Error).cause as ParseIssue) };
  }
  if (ast.errors?.length) return { issue: diagnostic(ast.errors[0]) };
  return {
    surface: moduleSurface(ast.program.body),
    examples: compareExamples(ast.program.body, file.criteria),
  };
}

export type InspectionRequest = Source & {
  baseline?: string;
  criteria?: string;
};
export async function inspectSource(file: InspectionRequest) {
  const current = await parseSource(file);
  const original =
    file.baseline === undefined
      ? undefined
      : await parseSource({ ...file, text: file.baseline });
  return {
    examples: current.examples,
    previousExamples: original?.examples,
    issue: current.issue,
    originalIssue: original?.issue,
    notes: compareSurface(original?.surface, current.surface),
  };
}
export type Inspection = Awaited<ReturnType<typeof inspectSource>>;
