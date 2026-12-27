// The model can mistake quoted examples and refusals for permission.
// In a mixed request with an explicit veto, offer an answer in chat.
export function discussionOnly(text: string) {
  const request = text
    .trim()
    .replace(/^(?:(?:could|can|would) you )?(?:please )?/i, "");
  return (
    /^(?:explain|discuss|critique|translate|summari[sz]e|proofread|review (?:the |this |my )?(?:prompt|request|example)|how (?:can|could|would|do|should) (?:we|i|you)|what (?:if|would happen|does|is|are)|why (?:does|did|is|are)|(?:give me |write )?(?:an? )?(?:example|prompt|tutorial) (?:of|for|to|on))\b/i.test(
      request,
    ) ||
    /^(?:"[^"]+"|'[^']+'|‘[^’]+’|“[^”]+”|`[^`]+`)[.!?]?$/u.test(request) ||
    /\b(?:do not|don['’]t|never|without) (?:actually |please |ever )?(?:create|generate|draw|render|paint|compose|sing|play|open|save|change|edit|use|run|undo|redo|creating|generating|drawing|running|saving|opening|editing)\b/i.test(
      request,
    )
  );
}
export function historyCommand(input: string, tool: "undo" | "redo") {
  const command = input
    .trim()
    .replace(/^(?:(?:could|can|would) you )?(?:please )?/i, "")
    .replace(/[.!?]+$/, "");
  return tool === "undo"
    ? /^(?:undo|go back)(?: (?:the |my )?(?:last |previous |one |a )?(?:chat )?(?:message|turn|reply|response|step))?$/i.test(
        command,
      )
    : /^(?:redo|restore(?= .*?(?:turn|message|reply|response|step)$))(?: (?:the |my )?(?:last |previous |one |a )?(?:chat )?(?:message|turn|reply|response|step))?$/i.test(
        command,
      );
}
