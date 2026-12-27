export type LineChange = {
  side: "first" | "second";
  line: number;
  text: string;
};

// Bounded LCS alignment preserves repeated names and line numbers. No
// fuzzy matches, inferred replacement pairs or model-generated text.
export function screenLineDiff(first: string[], second: string[]) {
  const n = first.length,
    m = second.length;
  if (n > 120 || m > 120) throw Error("Compare up to 120 lines per selection.");
  const score = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      score[i][j] =
        first[i] === second[j]
          ? 1 + score[i + 1][j + 1]
          : Math.max(score[i + 1][j], score[i][j + 1]);
  let i = 0,
    j = 0;
  const changes: LineChange[] = [];
  while (i < n || j < m) {
    if (i < n && j < m && first[i] === second[j]) {
      i++;
      j++;
    } else if (
      j === m ||
      (i < n &&
        (score[i + 1][j] > score[i][j + 1] ||
          (score[i + 1][j] === score[i][j + 1] && first[i] !== second[j + 1])))
    ) {
      changes.push({ side: "first", line: i + 1, text: first[i++] });
    } else changes.push({ side: "second", line: j + 1, text: second[j++] });
  }
  return changes;
}

// An exact line prevents e.g. "Not saved" or "Saved later" satisfying
// "Saved". Preserve case, punctuation, duplicates and internal spaces.
export function expectedLines(lines: string[], expected: string) {
  const key = expected.trim().normalize("NFC");
  if (!key || key.length > 300 || /[\p{Cc}\p{Cf}\u2028\u2029]/u.test(key))
    return;
  return lines.flatMap((line, i) =>
    line.normalize("NFC") === key ? [i + 1] : [],
  );
}
