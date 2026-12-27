# Review a patch from chat

## 0.231.0 · Open a unified diff

Attach one UTF-8 `.diff` or `.patch` in chat and choose **Review patch**. No model is needed. Ashkeeper reads only the attachment. It supports unified changes to existing relative paths, including ordinary Git headers. Split changes to fit 32 files, 128 sections, 12,000 lines, 5,000 characters per line and 500,000 characters overall. Renames, permissions, creation, deletion and binary files are outside this format.

## 0.232.0 · Follow the line numbers

The two columns track positions in the original and proposed text. **Changes only** hides unchanged context without renumbering either side.

## 0.233.0 · Check the last line

Each affected section reports missing final newlines. Invalid positions or sections after an end marker stop the review.

## 0.234.0 · Inspect warnings

Look for hidden characters displayed in brackets, conflict markers, trailing spaces and possible private values. These checks cover common patterns only. Review all source before sharing or running anything.

## 0.235.0 · Verify against an original

Choose **Check against original** and pick the original UTF-8 file up to 500 KB. Match its basename, the indicated positions, every removed and context line, and final newlines where applicable. A pure insertion needs surrounding context. Confirm the directory yourself. Unmentioned lines are outside the comparison.

## 0.236.0 · Review sections

Clear a checkbox to leave that section unchanged. Preview keeps the first 60,000 characters visible. The full copy preserves consistent LF or CRLF endings. **Forget original** clears the selected text from the review.

## 0.237.0 · Save separately

**Save reviewed ZIP** includes the entire revised file as `revised.txt` and a JSON report containing the relative path, selected sections, warnings and scope of verification. Nothing executes or overwrites the original.

## 0.238.0 · Change files

Switching files forgets the previous selection and original. Save a copy first to keep it. Only one file needs to be displayed at a time.

## 0.239.0 · Continue editing

For supported source files within workshop limits, replace the attachment with the checked draft. Open **Code workshop** for local edits and checks. The draft stays unsent until you ask for a reply.

## 0.240.0 · Count changes

The review and report count added, removed and unchanged context lines separately for the selected sections. Review these totals before saving. A matching patch can still contain errors.
