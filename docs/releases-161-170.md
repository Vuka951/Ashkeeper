# Make and review code changes beside chat

## 0.161.0 · Inspect an attached source

Attach a UTF-8 source to chat, type a goal such as “Fix addition on line 2” and select **Code workshop**. Review the numbered lines before asking the model for changes. Choose one source from up to four attachments, or move **Focus line** to another section. The workshop works with plain-text source files up to 240,000 characters and 12,000 lines with consistent LF or CRLF endings.

## 0.162.0 · Plan with the selected local model

**Plan change** asks the selected chat model for a small change and a possible test. The workshop sends the filename, goal and visible source excerpt to the local engine. The goal can have up to 600 characters. Up to 48 complete lines fit, with a tighter limit for a 2K context. No folder scan, chat history or personal instructions are involved. **Stop** cancels generation.

## 0.163.0 · Review exact edits

**Propose changes** works directly from the goal, using the start of the displayed plan when present. Compare original and replacement text before accepting anything. A proposal may replace up to 12 displayed lines. Each original line must match exactly, including indentation. A replacement can span multiple lines. The workshop rejects ambiguous, stale and off-screen edits.

## 0.164.0 · Check the revised file

The workshop checks the full revised text for size and line endings, rejects new merge markers in replacements and parses complete JSON files. It flags trailing spaces, possible placeholders and changed Python indentation. Expand **Preview revised file** for the complete text.

## 0.165.0 · Correct a failed attempt

If the first proposal fails a format or file check, the model gets one correction request with the diagnostic. This adds a local generation. Cancellation, engine failures and truncated replies end the attempt. A small model can still fail to follow the format. Try a narrower goal with a specific line number.

## 0.166.0 · Keep only the changes you want

Uncheck a line to exclude its edit, or expand **Revise line** to write a replacement. Checks run again after each change. **Restore model draft** returns to the original proposal. Changing the goal, focus or selected source starts a fresh proposal.

## 0.167.0 · Save a copy

**Save revised copy as ZIP** opens the local save dialog. The archive includes the full revised source as `revised.txt` and the filename, edits and checks as `changes.json`. UTF-8 byte order marks and line endings are preserved. Review the archive before sharing it because it includes the entire revised file and original text of replaced lines.

## 0.168.0 · Consult a second source

Select **Read-only reference** to include a short excerpt from another attached source, for example a test file. **Preview reference lines** shows what will be included. The two excerpts share a fixed budget. Only the main source can receive edits.

## 0.169.0 · Continue with a working copy

**Continue from revised copy** makes the checked text available for the next change in this workshop. Each source keeps its own history with up to four undo steps. **Discard revisions** resets that source. An accepted copy can also be exported. The report covers the most recent change while the text includes all accepted changes. Save each working copy you want to keep before closing. The original attachment and chat draft stay unchanged.

## 0.170.0 · Plan, edit and review

**Plan, edit and review** runs the steps in sequence. For a checked proposal that fits the review budget, the model looks for regressions and suggests concrete tests. It receives the proposed edits along with the same limited source context. Stopping review leaves a completed proposal available. Editing that proposal hides the earlier model review.

The workshop never runs the source, compiler, shell or suggested tests. Its checks cannot establish correctness or safety. Review and test exported changes in your own development environment before using them.

Use **Edit line** to supply a replacement yourself, including when a model is unavailable. The workshop rejects misleading control characters and limits the size of source lines, model outputs and advisory reviews.
