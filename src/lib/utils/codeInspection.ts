import { parsers } from "prettier/plugins/babel";
import type { ParserOptions } from "prettier";
import type { Source } from "./codeSource";

type ParseIssue = {
  reasonCode?: string;
  loc?: { line: number; column: number };
};
type Parsed = { errors?: ParseIssue[] };

function diagnostic(issue: ParseIssue) {
  const { loc, reasonCode } = issue;
  if (!loc || !reasonCode || !/^[a-zA-Z0-9]{1,80}$/.test(reasonCode))
    throw Error("The parser could not inspect this file.");
  const name = reasonCode.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return "Line " + loc.line + ", column " + (loc.column + 1) + " · " + name;
}

// Parse data only. Do not resolve imports, read config files or run plugins
// from attachments. Send back a small diagnostic instead of transferring an AST.
async function parseSource(file: Source) {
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
  return { issue: ast.errors?.length ? diagnostic(ast.errors[0]) : undefined };
}

export type InspectionRequest = Source & { baseline?: string };
export async function inspectSource(file: InspectionRequest) {
  const { issue } = await parseSource(file);
  const originalIssue =
    file.baseline === undefined
      ? undefined
      : (await parseSource({ ...file, text: file.baseline })).issue;
  return { issue, originalIssue };
}
export type Inspection = Awaited<ReturnType<typeof inspectSource>>;
