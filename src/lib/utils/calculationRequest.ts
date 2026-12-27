// Route only whole requests in the active composer. Preserve prose,
// ambiguous dates and ordinary questions for the selected chat model.
export function calculationRequest(draft: string) {
  const text = draft.trim();
  if (/^\/calc(?:\s|$)/i.test(text)) return text.slice(5).trim();
  if (text.length > 260 || /[\r\n]/.test(text)) return;
  const command = text.match(/^(calculate|what is|convert) (.+?)\??$/i);
  if (!command) return;
  const body = command[2].trim();
  if (
    /^-?\d+(?:\.\d+)?\s*(?:mm|cm|m|km|ft|in|mi|yd|g|kg|mg|oz|lb|ms|s|min|h|days|ml|l) (?:to|in) (?:mm|cm|m|km|ft|in|mi|yd|g|kg|mg|oz|lb|ms|s|min|h|days|ml|l)$/i.test(
      body,
    )
  )
    return body;
  if (command[1].toLowerCase() === "convert") return;
  if (/^-?\d+(?:\.\d+)?% (?:of|off) -?\d+(?:\.\d+)?$/i.test(body)) return body;
  if (
    /^[\d.()+*/÷×− -]+$/.test(body) &&
    /\d\s*[-+*/×÷−]\s*[-(\d.]/.test(body) &&
    !/^\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?$/.test(body)
  )
    return body;
}
