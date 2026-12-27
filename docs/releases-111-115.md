# Check an answer and recall earlier decisions

## 0.111.0 · Control what enters a summary

Conversation summaries and suggested preferences use up to seven completed exchanges. They skip stopped, interrupted, truncated, guide, tool and memory-disabled turns. Switching memory off also stops automatic summary refreshes and leaves the existing summary out of new requests. A summary already saved may still contain earlier information. You can edit or clear it in the conversation context.

## 0.112.0 · Find short names

Try “Who is Li?” Short names now count when choosing notes. In limited space, a matching fact label gets priority over a passing mention. Canonically equivalent Unicode spellings share a conflict group.

## 0.113.0 · Discuss an example safely

The planner checks for common English questions, quoted examples and explicit refusals before accepting a tool call. Use a direct command such as “Undo the last turn” to navigate history. Use **Send as text only** for other languages and ambiguous prompts.

## 0.114.0 · Follow up on a long reply

If the last exchange is too large to include, the Keeper can carry forward short excerpts near terms in your question. This uses the available history budget and can miss details in very long replies.

## 0.115.0 · Ask for a second pass

Try `/check Compare my two estimates and check the arithmetic` in text chat. The selected local model drafts an answer, then reviews a short excerpt against your request. Only the final pass appears in chat and speech. This takes two sequential calls and the same model can repeat a mistake. The extra pass skips image, help, continuation and mid-render replies.
