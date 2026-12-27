// JSON Pointer resolves only JSON fields and array indices. Reject inherited
// names and array properties such as length, even when a value would match.
export function pointerIssue(root: unknown, rule: string) {
  const match = rule.match(/^at (\/\S*) = (.+)$/);
  if (!match || /~(?![01])/.test(match[1]))
    return "Use at /field = value with a JSON pointer.";
  let expected: unknown;
  try {
    expected = JSON.parse(match[2]);
  } catch {
    return "Use a JSON scalar value.";
  }
  if (
    (expected !== null && typeof expected === "object") ||
    (typeof expected === "number" &&
      (!Number.isFinite(expected) ||
        (Number.isInteger(expected) && !Number.isSafeInteger(expected))))
  )
    return "Use a JSON string, finite safe number, boolean or null.";
  let current = root;
  for (const token of match[1].slice(1).split("/")) {
    const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
    if (
      !current ||
      typeof current !== "object" ||
      !Object.hasOwn(current, key) ||
      (Array.isArray(current) && !/^(?:0|[1-9]\d*)$/.test(key))
    )
      return "Path is missing.";
    current = (current as Record<string, unknown>)[key];
  }
  return expected === current ? undefined : "Value does not match.";
}
