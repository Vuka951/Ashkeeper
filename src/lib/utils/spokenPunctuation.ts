const marks: Record<string, string> = {
  comma: ",",
  "full stop": ".",
  "question mark": "?",
  "exclamation mark": "!",
  colon: ":",
  semicolon: ";",
  "new line": "\n",
  "new paragraph": "\n\n",
};

// Explicit editing action, never an instruction for voice routing.
// Require whole words to keep names such as "Colony" intact.
export function spokenPunctuation(text: string) {
  const words =
    /(?<!\S)(new paragraph|new line|full stop|question mark|exclamation mark|comma|colon|semicolon)[.!?,;:]?(?=$|\s)/giu;
  let out = "",
    start = 0;
  for (const hit of text.matchAll(words)) {
    let end = hit.index;
    while (end > start && /[ \t]/.test(text[end - 1])) end--;
    const mark = marks[hit[1].toLowerCase()];
    out += text.slice(start, end) + mark;
    start = hit.index + hit[0].length;
    if (mark.startsWith("\n"))
      while (start < text.length && /[ \t]/.test(text[start])) start++;
  }
  return out + text.slice(start);
}
