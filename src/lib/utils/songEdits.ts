// Mid/side is a stereo transform, not source separation. Keep the centre
// in both channels or the residual difference with its original polarity.
export function stereoPart(source: ArrayBuffer, part: "centre" | "sides") {
  const view = new DataView(source);
  if (
    source.byteLength < 48 ||
    source.byteLength % 4 ||
    view.getUint16(20, true) !== 1 ||
    view.getUint16(22, true) !== 2 ||
    view.getUint16(34, true) !== 16 ||
    view.getUint32(36) !== 0x64617461
  )
    throw Error("Choose a stereo Studio recording.");
  const output = source.slice(0);
  const samples = new Int16Array(output, 44);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 2) {
    const l = samples[i],
      r = samples[i + 1];
    const value = Math.trunc((part === "centre" ? l + r : l - r) / 2);
    samples[i] = value;
    samples[i + 1] = part === "centre" ? value : -value;
    peak = Math.max(peak, Math.abs(value));
  }
  if (!peak) throw Error("This recording has no audible " + part + " signal.");
  return output;
}
export function lyricsText(lyrics: string) {
  return lyrics
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !/^\[.*\]$/.test(s));
}
export function syncedLyrics(
  lines: string[],
  starts: number[],
  duration: number,
) {
  if (
    !lines.length ||
    starts.length !== lines.length ||
    starts.some(
      (s, i) =>
        !Number.isFinite(s) ||
        s < 0 ||
        Math.round(s * 1000) >= Math.round((starts[i + 1] ?? duration) * 1000),
    )
  )
    throw Error("Mark each line in playback order.");
  function stamp(s: number) {
    return new Date(Math.round(s * 1000))
      .toISOString()
      .slice(11, 23)
      .replace(".", ",");
  }
  return lines
    .map((line, i) =>
      [
        i + 1,
        stamp(starts[i]) + " --> " + stamp(starts[i + 1] ?? duration),
        line,
        "",
      ].join("\n"),
    )
    .join("\n");
}

// Keep the author's lines. Only accept sequential word matches from Whisper,
// never invent a timestamp for a missing verse or an instrumental intro.
export function matchWords(
  lines: string[],
  words: [string, number][],
  duration: number,
) {
  const clean = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const tokens = words
    .map(([word, ms]) => ({ word: clean(word), time: ms / 1000 }))
    .filter((t) => t.word);
  let cursor = 0;
  const starts: number[] = [];
  for (const line of lines) {
    const wanted = line.split(/\s+/).map(clean).filter(Boolean);
    let found = false;
    for (let j = cursor; j < tokens.length; j++) {
      if (
        tokens[j].word !== wanted[0] ||
        tokens[j].time <= (starts.at(-1) ?? -1)
      )
        continue;
      if (!wanted.every((word, k) => tokens[j + k]?.word === word)) continue;
      starts.push(tokens[j].time);
      cursor = j + wanted.length;
      found = true;
      break;
    }
    if (!found)
      throw Error("Whisper missed a line. Tap each line as it plays.");
  }
  syncedLyrics(lines, starts, duration);
  return starts;
}
