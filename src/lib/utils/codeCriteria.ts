import { hiddenCode, type Source } from "./codeSource";
export type Criterion = { rule: string; error?: string };

export function checkCriteria(file: Source, input: string): Criterion[] {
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
  return rules.map((rule) => {
    if (rule.startsWith("+ ") || rule.startsWith("- ")) {
      const match = file.text.includes(rule.slice(2));
      if (rule[0] === "+" && !match)
        return { rule, error: "Required text is missing." };
      if (rule[0] === "-" && match)
        return { rule, error: "Forbidden text is still present." };
      return { rule };
    }
    return { rule, error: "Use a supported acceptance check." };
  });
}
