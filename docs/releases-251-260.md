# Control which personal details the Keeper remembers

## 0.251.0

In **Settings → Memories**, a category like `@only Writer` limits future prompt selection to a matching assistant. Name matching ignores case and normalizes Unicode. Malformed restrictions become inactive and the editor asks for a correction. The UI shows who can use the note before saving. Local settings and earlier chat history remain visible.

## 0.252.0

Open **Find memories** to search the current set by text and category or filter high-importance, assistant-only and expiring notes. The list refreshes at the next expiry without polling. Search filters do not change the underlying set or affect exports.

## 0.253.0

Before importing memory JSON, review how many entries would be new, duplicated or expired and the projected character count. Skip items or discard the batch. The preflight checks tags and assistant restrictions, removes unrelated metadata, and blocks over-quota batches. The local database checks again when importing.

## 0.254.0

In **Explore → Context**, try **Preview memory for a question**. The preview estimates which saved preferences fit the current assistant, project, model and chat exclusions. It lists selected notes and reports omitted counts. No test request reaches a model. Routing, project instructions, media and other context can change the eventual selection.

## 0.255.0

Small-context retrieval now recognizes common English personal questions about preferred names, location, time zone, age and units. Simple phrases such as “I go by Zoë” can be compared with matching labeled notes. The original wording stays intact. The heuristic does not infer a legal name or resolve competing personal claims on its own.

## 0.256.0

Choose **Listen**, **Coach**, **Teach by asking**, **Think through a choice** or **Pair program** under conversation context. Inspect the proposed instructions and response length, edit either field, or restore the previous settings. Save conversation settings to keep them in this chat.

## 0.257.0

Manual local summaries are reviewed before they replace the draft. Stop generation or discard the proposal without losing the previous summary. Incomplete replies are rejected. The model receives a bounded set of recent eligible text exchanges plus any previous summary. Tool results, attached files, interrupted responses and memory-disabled turns are skipped. The separate automatic refresh option remains opt-in.

## 0.258.0

Choose **Keep excerpts in this conversation** to append selected user messages from up to seven recent eligible exchanges. Include assistant suggestions only if desired. Long messages use a marked excerpt. The tool checks the 2,000-character limit and provides an undo action before saving.

## 0.259.0

In **Memory sources and exclusions**, choose a recent complete short user message or ask the local model to identify a preference. A generated suggestion must match a complete line the user wrote. Compare the source message with the editable draft. A matching quote can still be context-dependent, so approval remains manual.

## 0.260.0

A proposed memory shows its global or project scope, duplicate and conflict warnings, quota use, optional assistant restriction and expiry. A selected assistant is restrictive by default. Choose one, seven, thirty or ninety days, or keep it until deletion. **Approve memory** saves immediately. Conversation settings are saved separately.
