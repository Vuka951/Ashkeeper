# Check and correct source edits offline

## 0.201.0

In Code workshop, choose **Check source syntax** for JavaScript, TypeScript, JSX or TSX. A disposable worker uses the bundled Prettier Babel parser on the complete source. It reports the first parser diagnostic with a one-based position. Imports, package scripts, project configuration and attached code never run. Parsing does not establish type safety or runtime behavior.

## 0.202.0

Each candidate for a supported source is checked automatically after a short pause. Compare the original and revised diagnostics. A syntax error, pending check or unavailable worker blocks accepting or saving the proposed revision. Retry a failed worker startup. Checks stop after five seconds or when the input changes.

## 0.203.0

Review added or removed static module references and exported names when both versions parse. The advisory summary shows up to four examples per category. It covers common ES module declarations and omits dynamic imports, CommonJS, destructuring and full dependency analysis.

## 0.204.0

Open **Acceptance checks** to keep up to 12 requirements per file, with 1,200 characters total. Start a line with `+ ` to require literal text or `- ` to forbid it. Checks are case-sensitive and run on the complete revision. Unrecognized or failing requirements prevent accepting and saving the proposal. Requirements disappear when the workshop closes.

## 0.205.0

For JSON, compare scalar values with a rule such as `at /items/0/enabled = true`. Strings need double quotes. The pointer supports escaped slash and tilde, own fields and zero-based array indices. Spaces in pointers, compound expected values and unsafe integers are unsupported. Decimal comparisons use JavaScript number precision.

## 0.206.0

For JS or TS, try `add(2, 3) = 5`. The worker compares the arithmetic expression in a single-return top-level function declaration. It supports up to eight safe integer arguments, safe integer intermediates, unary minus and the operators `+ - * / %`. Calls, property access, variables outside the parameters, loops, arrows, asynchronous code and unsupported expressions fail the check. This tests the isolated expression, without invoking the function or a test runner.

## 0.207.0

With a selected read-only reference, choose **Add from reference** to bring a visible simple numeric assertion such as `assert(add(2, 3) === 5);` into the requirements. Up to four suggestions appear at a time. Compare checks against the current working source to spot regressions and newly passing cases.

## 0.208.0

On an unchanged model draft, choose **Repair failed check** to send the displayed failure and the original brief for one replacement proposal. The request includes the selected source and optional reference excerpt. It omits other requirements and the discarded draft. A diagnostic over 320 characters needs manual revision. Inspect the new proposal after the checks rerun. No automatic application or repeated repair loop occurs.

## 0.209.0

The revised copy ZIP now includes `changes.diff`, a unified diff with up to three lines of nearby context. It describes only the last step from the current source, preserves BOM, CRLF and missing terminal newline markers, and uses a conservative ASCII basename or `source.txt`. Review the target and patch before use. The original source stays untouched.

## 0.210.0

The archive report records the acceptance count, how many previously failed, any syntax and module review notes, and whether code was run or type-checked. The report stays linked to the accepted revision through undo and redo. Raw local rules and model messages are left out. Revised source, edits and the selected filename remain part of the archive.
