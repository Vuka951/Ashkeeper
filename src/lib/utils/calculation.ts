import { duration } from "./duration";
import { calendarCalculation } from "./calendarCalculation";
export type Answer = { value: string; steps: string[] };
type Ratio = { n: bigint; d: bigint };
function ratio(n: bigint, d = 1n): Ratio {
  if (!d) throw Error("Division by zero has no defined result.");
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  let a = n < 0n ? -n : n,
    b = d;
  while (b) [a, b] = [b, a % b];
  return { n: n / a, d: d / a };
}

function operate(x: Ratio, op: string, y: Ratio) {
  if (op === "+") return ratio(x.n * y.d + y.n * x.d, x.d * y.d);
  if (op === "-") return ratio(x.n * y.d - y.n * x.d, x.d * y.d);
  if (op === "*") return ratio(x.n * y.n, x.d * y.d);
  return ratio(x.n * y.d, x.d * y.n);
}

function literal(text: string) {
  const [whole, part = ""] = text.split(".");
  return ratio(BigInt(whole + part), 10n ** BigInt(part.length));
}

function format({ n, d }: Ratio) {
  if (d === 1n) return n.toString();
  const numerator = (n < 0n ? -n : n) * 1000000000000n;
  const digits = ((numerator + d / 2n) / d).toString().padStart(13, "0");
  const fraction = digits.slice(-12).replace(/0+$/, "");
  const result =
    (n < 0n ? "-" : "") +
    digits.slice(0, -12) +
    (fraction ? "." + fraction : "");
  return numerator % d ? n + "/" + d + " ≈ " + result : result;
}

// Ratios to metres, grams, seconds and litres respectively.
const units = new Map<string, readonly [number, string]>([
  ["m", [0, "1"]],
  ["km", [0, "1000"]],
  ["mm", [0, "0.001"]],
  ["cm", [0, "0.01"]],
  ["ft", [0, "0.3048"]],
  ["in", [0, "0.0254"]],
  ["mi", [0, "1609.344"]],
  ["yd", [0, "0.9144"]],
  ["g", [1, "1"]],
  ["kg", [1, "1000"]],
  ["mg", [1, "0.001"]],
  ["lb", [1, "453.59237"]],
  ["oz", [1, "28.349523125"]],
  ["s", [2, "1"]],
  ["min", [2, "60"]],
  ["h", [2, "3600"]],
  ["ms", [2, "0.001"]],
  ["days", [2, "86400"]],
  ["L", [3, "1"]],
  ["mL", [3, "0.001"]],
  ["l", [3, "1"]],
  ["ml", [3, "0.001"]],
] as const);

function convert(value: string, from: string, to: string): Answer {
  const a = units.get(from);
  const b = units.get(to);
  if (!a || !b || a[0] !== b[0])
    throw Error(
      "Choose matching units, such as km to mi, kg to lb, ml to l or min to h.",
    );
  const result = evaluate(value + " * " + a[1] + " / " + b[1]);
  return { ...result, value: result.value + " " + to };
}

// Arithmetic only. No interpreter, functions, external data or implicit
// multiplication. The total input bound also limits intermediate digit counts.
export function calculate(text: string): Answer {
  if (!text.trim()) throw Error("Try /calc 32 * (7 + 4).");
  if (text.length > 240) throw Error("Use at most 240 characters.");
  const date = calendarCalculation(text.trim()) ?? duration(text.trim());
  if (date) return date;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(text))
    throw Error("For a calendar shift, try 2028-02-28 + 1 day.");
  const conversion = text
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*([a-z]+)\s+(?:to|in)\s+([a-z]+)$/i);
  if (conversion) return convert(conversion[1], conversion[2], conversion[3]);
  const percent = text
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*%\s+(of|off)\s+(-?\d+(?:\.\d+)?)$/i);
  if (percent) {
    const [, amount, kind, base] = percent;
    const factor =
      kind.toLowerCase() === "off" ? "(100 - (" + amount + "))" : amount;
    return evaluate("(" + base + ") * " + factor + " / 100");
  }
  const delta = text
    .trim()
    .match(/^percent change from (-?\d+(?:\.\d+)?) to (-?\d+(?:\.\d+)?)$/i);
  if (delta) {
    const [, a, b] = delta;
    if (a.startsWith("-") || literal(a).n === 0n)
      throw Error("Choose a positive starting value for percent change.");
    const answer = evaluate("((" + b + ") - " + a + ") * 100 / " + a);
    return { ...answer, value: "(" + answer.value + ")%" };
  }
  const sides = text.split("=");
  if (sides.length === 1) return evaluate(text);
  if (sides.length !== 2)
    throw Error("Compare two arithmetic expressions with one equals sign.");
  const [left, right] = sides.map(evaluate);
  return {
    value: left.value === right.value ? "Equal" : "Different",
    steps: [
      "Left · " + left.value,
      ...left.steps,
      "Right · " + right.value,
      ...right.steps,
    ],
  };
}

function evaluate(text: string): Answer {
  const input = text
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-");
  const tokens = input.match(/\d+(?:\.\d+)?|\.\d+|\S/g) ?? [];
  const steps: string[] = [];
  function reduce(x: Ratio, op: string, y: Ratio) {
    const next = operate(x, op, y);
    steps.push(
      "(" + format(x) + ") " + op + " (" + format(y) + ") → " + format(next),
    );
    return next;
  }
  let index = 0;
  function atom(depth: number): Ratio {
    if (depth > 20) throw Error("Use fewer nested operations.");
    const token = tokens[index++];
    if (token === "-") {
      const r = atom(depth + 1);
      return ratio(-r.n, r.d);
    }
    if (token === "(") {
      const nested = expression(depth + 1);
      if (tokens[index++] !== ")") throw Error("Missing closing parenthesis.");
      return nested;
    }
    if (!token || !/[0-9]/.test(token))
      throw Error("Expected a decimal number or parentheses.");
    return literal(token);
  }
  function product(depth: number) {
    let x = atom(depth);
    while (["*", "/"].includes(tokens[index]))
      x = reduce(x, tokens[index++], atom(depth));
    return x;
  }
  function expression(depth: number) {
    let x = product(depth);
    while (["+", "-"].includes(tokens[index]))
      x = reduce(x, tokens[index++], product(depth));
    return x;
  }
  const result = expression(0);
  if (index !== tokens.length)
    throw Error("Use explicit +, −, × or ÷ between numbers.");
  return { value: format(result), steps };
}
