// Route only whole requests in the active composer. Preserve prose,
// ambiguous dates and ordinary questions for the selected chat model.
export function calculationRequest(draft: string) {
  const text = draft.trim();
  if (/^\/calc(?:\s|$)/i.test(text)) return text.slice(5).trim();
  if (text.length > 260 || /[\r\n]/.test(text)) return;
  const command = text.match(/^(calculate|what is|convert) (.+?)\??$/i);
  if (!command) return;
  const body = command[2].trim();
  const conversion = body.match(
    /^-?\d+(?:\.\d+)?\s*([a-z]+) (?:to|in) ([a-z]+)$/i,
  );
  if (conversion) {
    const unit =
      /^(?:mm|cm|m|km|ft|in|mi|yd|g|kg|mg|oz|lb|ms|s|min|h|days|m[lL]|[lL])$/;
    if (unit.test(conversion[1]) && unit.test(conversion[2])) return body;
    return;
  }
  if (command[1].toLowerCase() === "convert") return;
  if (/^-?\d+(?:\.\d+)?% (?:of|off) -?\d+(?:\.\d+)?$/i.test(body)) return body;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(body)) return;
  if (
    command[1].toLowerCase() === "what is" &&
    /^\d{1,4}[-/]\d{1,2}(?:[-/]\d{1,4})?$/.test(body)
  )
    return;
  if (
    /^[\d.()+*/÷×− -]+$/.test(body) &&
    /\d/.test(body) &&
    /[-+*/×÷−]/.test(body)
  )
    return body;
}
