# Review private work, verify updates and search the refreshed guide

## 0.156.0 · Stop pending work

Stop narration to leave an adventure journal unchanged. Cancelling speech clears queued sentences. New requests respect memory exclusions when looking up recent creations. Chat releases its extra copy of a selected file after attaching it. Check an OCR selection again if it disappears before copying.

## 0.157.0 · Review edits with the keyboard

Move the screenshot selection with the arrow keys. Hold Shift to resize or Alt to move one pixel at a time. The review shows the size and position, and focus returns to the canvas after an edit. Document previews wait for a pause in typing before rescanning.

## 0.158.0 · Check for a stable update

Update checks require HTTPS and limit the amount of release metadata read into memory. The app rejects drafts and prereleases, hides stale results during a new check and reports a cancelled download. A verified installer is flushed to disk before it appears at the destination. You still decide when to run it.

## 0.159.0 · Verify what ships

The release tests compare both lockfiles with the app manifests. Mac installer inspection checks the bundled engine notices and executables. The optional draft workflow accepts a pre-existing release tag only when it points to the verified commit. Publishing remains a separate decision.

## 0.160.0 · Find help offline

Try `/help team`, `/help compare documents` or `/help animate an image`. The built-in handbook includes eleven more sections with local search vectors. The upgrade preserves edited, replaced and deleted Library copies. The video editor can send the saved clip to the system player when you choose **Save and open locally**. The regular Save action only writes the clip.

## Five review passes across the release series

The table records the integration path, failure case, privacy boundary, resource limit and regression check reviewed for each group. Browser tests stub desktop commands. They can exercise the real browser encoder and synthetic capture streams, but cannot verify operating-system permission and save dialogs.

| Versions | 1 · Integration | 2 · Failure handling | 3 · Privacy and scope | 4 · Resource use | 5 · Regression coverage |
| --- | --- | --- | --- | --- | --- |
| 111–115 | Memory and follow-up prompts | Empty and stopped drafts | Skip private turns and quoted actions | Bound recap and review context | Short names, Unicode, second pass |
| 116–120 | Typing, listening and speaking | Skip reactions to incomplete answers | Wave stays out of history | Shared weather timer and automatic rest | Keyboard, reduced motion and power states |
| 121–125 | Reuse framing and checkpoints | Missing checkpoint fallback | Explicit reference selection | Smaller compatible models and four references | Mask edges, layouts and vision verdicts |
| 126–130 | Speech stream and vocal mix | Stop on a failed append | Replay without repeating tools | Serial voice playback | Speech queue, pacing and stem levels |
| 131–135 | Branch, travel and return | Stop pending narration | Omit hidden locations and rewind state from player exports | Limit previous visits in prompts | Relationship loops, repairs and snapshots |
| 136–140 | Plan, draft, review and revise | Block missing links and incomplete results | Text roles have no shell or file permissions | Run roles sequentially | Task order, recovery and cancellation |
| 141–145 | Preview, reorder and export | Keep exact line ranges | Fixed ZIP paths and explicit file selection | Four excerpt candidates and delayed previews | Phrase boundaries, citations and ZIP contents |
| 146–150 | Chat and appearance settings | Preserve drafts on failed writes | Temporary chats retain existing preferences | Suspend hidden scene effects | Keyboard controls, overrides and persistence |
| 151–155 | Capture, redact, extract and animate | Abort interrupted video | Stop capture before attachment | Single frame and bounded encoder output | Synthetic picker, OCR and clip encoding |
| 156–160 | Update, package and migrate | Reject stale or mismatched release data | Preserve user-edited guides | Bound metadata and installer size | Version checks, native tests and handbook lookup |

## Validation boundaries

The local smoke run on an 8 GB Apple silicon Mac exercised chat, vision, OCR, embedding search, image generation, Studio, speech rendering and synthetic dictation. It used the installed models and disposable test data. The run checked each workflow separately. Long-running memory use remains unmeasured.

The team workflow uses a single writer in different roles. Video uses procedural effects on still images. Screen access requires a user action and compatible webview. No continuous screen monitoring or unrestricted desktop control is enabled. Voice, image and music quality depend on the installed engines. Before public distribution, test signed installers on clean machines, microphone and speaker interaction, platform permission prompts, upgrades and recovery with a backup.
