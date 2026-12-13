export type Plan = { kind: "find" | "create"; value: string };
export function parsePlan(raw: string): Plan {
  let data;
  try {
    data = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    data = null;
  }
  if (
    data &&
    Object.keys(data).length === 2 &&
    (data.kind === "find" || data.kind === "create") &&
    typeof data.value === "string" &&
    data.value.trim() &&
    data.value.length <= 80 &&
    !/[\\/\p{Cc}]/u.test(data.value)
  )
    return { kind: data.kind, value: data.value.trim() };
  throw Error(
    "The model couldn’t suggest a supported action. Choose one manually below.",
  );
}
