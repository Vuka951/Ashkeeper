# Offline workflows and release checks

This milestone brings together ten groups of changes since [0.200.0](releases-191-200.md). Start with a draft in chat. You can inspect files, plan your week or calculate without loading a language model.

## 0.291.0 · Check the units

Metric prefixes are case sensitive. Use mg for milligrams, mL or ml for millilitres, L or l for litres. Unsupported prefixes are rejected. Use `/calc 2028-02-28 + 1 day` for calendar arithmetic. For ambiguous short expressions, try `Calculate 8/2` or `/calc 8/2`.

## 0.292.0 · Keep commands local

The composer holds explicit `/calc` and `/code` requests while another turn or creation is active. Remove attachments before calculating. Normal draft storage still applies. [Calculation examples](releases-281-290.md).

## 0.293.0 · Preserve unusual text

[Table explorer](releases-241-250.md) represents invisible direction and formatting characters with JSON escape sequences. Reading the JSON restores the original values. Review the included columns and matches before sharing an unencrypted export.

## 0.294.0 · Inspect long fields

Use **Show full cell** to expand a long field. Export and attachment replacement retain the complete field. Compact JSON keeps one record per line for better excerpts. Large tables can still exceed Code workshop limits.

## 0.295.0 · Confirm the column layout

The explorer checks separators across multiple records. If several fit, choose one before exporting. Changing it restores all columns. Discard pending column changes to keep existing filters.

## 0.296.0 · Carry edits between tools

[Code workshop](releases-201-210.md) preserves common Unicode basenames and spaces in diff headers. Other names fall back to source.txt. Check the target before use. [Patch review](releases-231-240.md) accepts original text up to 1 MB and 500,000 characters, with unchanged context lines up to 240,002 characters. It follows the original file’s line ending convention. A selection that would leave the text unchanged is rejected.

## 0.297.0 · Review the whole copy

Check selected section numbers and inspect warnings for possible private values anywhere in the revised file. Warnings use line numbers and can miss sensitive content. Review manually before sharing. Neither workflow runs the program or modifies the original.

## 0.298.0 · Check preview downloads

Check the three preview installers against SHA256SUMS. The new packaging helper checks names, version, sizes and container headers before hashing. These checks detect file mismatches. They cannot establish publisher identity. Automatic updates still require signed artifacts.

## 0.299.0 · Test the desktop builds

The browser jobs exercise local tools, [screenshot review](releases-211-220.md), [task requests](releases-221-230.md), [memory](releases-251-260.md), [image editing](releases-261-270.md) and [voice](releases-271-280.md). Linux also tests the compiled frontend, including the code parser worker. Browser tests use synthetic files and simulated desktop calls. Test the actual hardware and models you plan to use.

## 0.300.0 · Find help offline

Try `/help patch review`, `/help CSV`, `/help calc` or `/help dictation review`. The updated handbook includes local search vectors. The migration replaces only known untouched versions. Edited guides and deletions are respected.
