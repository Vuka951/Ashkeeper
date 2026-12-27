import type { Statement } from "./codeSurface";
type Term = {
  type: string;
  name?: string;
  value?: number;
  argument?: Term;
  operator?: string;
  left?: Term;
  right?: Term;
};
type FunctionNode = Statement & {
  async?: boolean;
  generator?: boolean;
  params?: Term[];
  body?: { body: Term[] };
};

// Compare one arithmetic expression, never interpret a program. No calls,
// lookups, imports, assignment, loops, implicit conversions or global scope.
function arithmetic(
  term: Term | undefined,
  variables: Map<string, number>,
  depth = 0,
): number | undefined {
  if (!term || depth > 16) return;
  if (term.type === "NumericLiteral")
    return Number.isSafeInteger(term.value) ? term.value : undefined;
  if (term.type === "Identifier" && term.name) return variables.get(term.name);
  if (term.type === "UnaryExpression" && term.operator === "-") {
    const n = arithmetic(term.argument, variables, depth + 1);
    return n === undefined ? undefined : -n;
  }
  if (term.type !== "BinaryExpression") return;
  const a = arithmetic(term.left, variables, depth + 1),
    b = arithmetic(term.right, variables, depth + 1);
  if (a === undefined || b === undefined) return;
  let result: number;
  switch (term.operator) {
    case "+":
      result = a + b;
      break;
    case "-":
      result = a - b;
      break;
    case "*":
      result = a * b;
      break;
    case "/":
      if (b === 0 || a % b !== 0) return;
      result = a / b;
      break;
    case "%":
      result = a % b;
      break;
    default:
      return;
  }
  return Number.isSafeInteger(result) ? result : undefined;
}
function compare(
  functions: Map<string, FunctionNode | undefined>,
  rule: string,
) {
  const match = rule.match(/^([A-Za-z_$][\w$]*)\(([^()]*)\)\s*=\s*(-?\d+)$/);
  if (!match) return;
  const args = match[2].trim() ? match[2].split(",").map((s) => s.trim()) : [];
  if (
    args.length > 8 ||
    !args.every((x) => /^-?\d+$/.test(x) && Number.isSafeInteger(Number(x))) ||
    !Number.isSafeInteger(Number(match[3]))
  )
    return;
  const fn = functions.get(match[1]);
  if (!fn) return;
  const statements = fn.body?.body;
  if (
    fn.generator ||
    fn.async ||
    !fn.params ||
    fn.params.length !== args.length ||
    statements?.length !== 1 ||
    statements[0].type !== "ReturnStatement"
  )
    return;
  const vars = new Map<string, number>();
  for (const [i, param] of fn.params.entries()) {
    if (param.type !== "Identifier" || !param.name || vars.has(param.name))
      return;
    vars.set(param.name, Number(args[i]));
  }
  const value = arithmetic(statements[0].argument, vars);
  if (value !== undefined) return { value, expected: Number(match[3]) };
}
export function compareExamples(body: Statement[], criteria = "") {
  const rules = criteria
    .slice(0, 1200)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^[A-Za-z_$][\w$]*\(/.test(line))
    .slice(0, 12);
  const functions = new Map<string, FunctionNode | undefined>();
  if (rules.length)
    for (const entry of body) {
      const fn = entry.declaration ?? entry;
      if (fn.type === "FunctionDeclaration" && fn.id?.name) {
        const name = fn.id.name;
        functions.set(name, functions.has(name) ? undefined : fn);
      }
    }
  return rules.map((rule) => ({ rule, comparison: compare(functions, rule) }));
}
export type ExampleResults = ReturnType<typeof compareExamples>;
