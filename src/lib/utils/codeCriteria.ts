import type { ExampleResults } from "./codeExamples";
import { pointerIssue } from "./codePointer";
import { hiddenCode, type Source } from "./codeSource";
export type Criterion = { rule: string; error?: string };

export function checkCriteria(
  file: Source,
  input: string,
  examples?: ExampleResults,
): Criterion[] {
  const rules = input
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (rules.length > 12 || input.length > 1200 || hiddenCode.test(input))
    return [
      {
        rule: "Acceptance checks",
        error:
          "Use up to 12 checks and 1,200 characters without hidden controls.",
      },
    ];
  let parsed: unknown;
  return rules.map((rule) => {
    if (rule.startsWith("at ") && /\.json$/i.test(file.name)) {
      if (parsed === undefined) {
        try {
          parsed = JSON.parse(file.text);
        } catch {
          return { rule, error: "Invalid JSON." };
        }
      }
      return { rule, error: pointerIssue(parsed, rule) };
    }
    if (rule.startsWith("+ ") || rule.startsWith("- ")) {
      const match = file.text.includes(rule.slice(2));
      if (rule[0] === "+" && !match)
        return { rule, error: "Required text is missing." };
      if (rule[0] === "-" && match)
        return { rule, error: "Forbidden text is still present." };
      return { rule };
    }
    const example = examples?.find((entry) => entry.rule === rule);
    if (example) {
      if (!example.comparison)
        return {
          rule,
          error:
            "Cannot check this expression. Use a single arithmetic return and safe integers.",
        };
      const { expected, value } = example.comparison;
      if (expected !== value)
        return {
          rule,
          error: "Calculated " + value + " instead of " + expected + ".",
        };
      return { rule };
    }
    return { rule, error: "Use a supported acceptance check." };
  });
}

// Suggest only complete assertions already visible in the selected reference.
// No import resolution, expression evaluation or automatic changes to criteria.
export function referenceChecks(excerpt: string, existing: string) {
  const prior = new Set(
    existing
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean),
  );
  if (prior.size >= 12) return [];
  const found = new Set<string>();
  for (const row of excerpt.split("\n").slice(0, 48)) {
    const match = row.match(
      /^\d+ \| \s*assert\(([A-Za-z_$][\w$]*\([\d, \t-]*\))\s*===\s*(-?\d+)\);?\s*$/,
    );
    if (!match) continue;
    const rule = match[1] + " = " + match[2];
    if (
      rule.length <= 120 &&
      existing.length + rule.length + 1 <= 1200 &&
      !prior.has(rule)
    )
      found.add(rule);
    if (found.size === 4) break;
  }
  return [...found];
}
