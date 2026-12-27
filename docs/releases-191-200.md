# Choose source files and review the Keeper’s work

## 0.191.0 · Compare local code edits

The edit prompt includes an example of a two-line change with quotes. To compare installed local engines with synthetic inputs, run `python3 scripts/evaluate-code.py --constrain /path/to/llama-server /path/to/model.gguf`. This opens a temporary loopback server and compares data. It never executes replies. Omit the flag for free-form JSON.

In one run on an 8 GB Apple silicon Mac, Qwen3.5 Q4_K_M at 2B matched 3 of 6 original expected edits, and 4B matched 5. Constraining JSON alone left both scores unchanged. Adding the example to the constrained request produced 5 and 6 exact matches respectively. The smaller model dropped a trailing comma from the original JSON line. The workshop rejects a mismatch. Six fixtures cannot predict general coding accuracy or speed. The script tests single responses, before any correction or review.

## 0.192.0 · Keep model output separate from actions

The bundled engine can constrain the shape of code proposals and screen explanations. The app still validates the result. A model can return plausible but incorrect information. In small trials the 2B model repeatedly cited the wrong line in a multi-line screen selection. Choose one line and compare the explanation to what you see. Window operations never follow a model instruction.

## 0.193.0 · Select sources

Use **+ → Source files**. Choose UTF-8 files up to 240 KB each. Ashkeeper filters names and sizes locally. Nothing is selected by default. Choose up to four files. Attaching creates a draft and leaves the originals untouched.

## 0.194.0 · Browse a small folder

Where supported, **Choose folder** offers a temporary list. Relative paths below the root appear in the draft. Hidden paths and common dependency, build and generated files are skipped. Choose a smaller directory if it has over 20,000 entries or over 2,000 candidate files. The browser may enumerate all entries before the app can apply these limits.

## 0.195.0 · Filter by path

Type words from the path or filename. Matches in filenames come first. The list shows 40 items at a time and identifies selected files outside the filter.

## 0.196.0 · Find related sources

Select a JavaScript or TypeScript file, then choose **Find related files**. Ashkeeper looks for direct relative imports near the start of the selected files. It checks names from the picker without reading other files. Add suggestions yourself. Dynamic paths, aliases and generated code may not resolve correctly.

## 0.197.0 · Check private values

The source picker checks selected files for some likely literal credentials and private keys before attaching. It shows filenames and line numbers. Clear the selection or review the originals before proceeding. This check is limited to the picker. It cannot catch every private value.

## 0.198.0 · Start from chat

Type `/code Fix the rounding on line 30` in an idle chat. Attach a source if needed and press Enter again. The command opens Code workshop and leaves your draft in place. Model inference starts only when you choose an action in the workshop.

## 0.199.0 · Dismiss nested panels

Press Escape in Canvas to dismiss a model or LoRA picker without leaving the workspace.

## 0.200.0 · Search the updated handbook

Try `/help code workshop`, `/help Mac window tools` or `/help agenda`. Existing, untouched guide copies update locally. Edited copies and deletions are respected.

For the other parts of this milestone see [Code workshop](releases-161-170.md), [screen and window tools](releases-171-180.md) and [project tasks](releases-181-190.md).
