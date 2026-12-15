import type { Command } from "./plan";
import { intent } from "./toolRequest";

export function copyRequested(task: string) {
  return (
    /\b(?:(?:duplicate|copy)\s+(?!of\b)|(?:make|create|save|give me)\b.{0,40}\b(?:copies|copy)\b)/i.test(
      task,
    ) &&
    !/\b(?:find|list|show|locate|search for)\b.*\b(?:duplicate|copy|copies|duplicates)\b/i.test(
      task.replace(/\b(?:and|then)\s+(?:duplicate|copy|make copies)\b.*/i, ""),
    ) &&
    !/\b(don['’]t|do not|not|never|avoid|without|whether|explain|instead of|how (?:to|can i|do i)|delete|remove|move|overwrite)\b/i.test(
      task,
    )
  );
}

// Tool choice belongs to the model. Only unqualified requests for a clear
// set of screenshots may skip the file chooser in Always allow mode.
export function clearScreenshotSet(task: string, count: number) {
  const request = task.trim().toLowerCase();
  if (
    !/^(?:(?:can|could|will|would) you |please )*(?:copy|duplicate|(?:create|make) (?:a copy|copies) of) /.test(
      request,
    )
  )
    return false;
  const words = request.split(/[\s,.!?_-]+/).filter(Boolean);
  if (
    !words.every((word) =>
      /^(?:can|could|will|would|you|please|duplicate|copy|copies|create|make|a|the|of|my|these|all|both|two|2|screen|shots?|captures?|screenshots?|screencaptures?|on|desktop|so|there|are|is|each)$/.test(
        word,
      ),
    )
  )
    return false;
  if (/\b(?:both|two|2)\b/.test(request)) return count === 2;
  return count === 1 || /\ball\b/.test(request);
}

type Schema = Record<string, unknown>;
function tool(
  name: string,
  description: string,
  properties: Record<string, Schema>,
) {
  return {
    type: "function",
    function: {
      name,
      description,
      parameters: {
        type: "object",
        properties,
        required: Object.keys(properties),
        additionalProperties: false,
      },
    },
  };
}
export function readTools() {
  const text = { type: "string" };
  const tools = [
    tool(
      "search_files",
      "Search by a short part of a filename, without a path. Try a shorter word after no matches.",
      { query: text },
    ),
    tool(
      "list_images",
      "List image files in the chosen folder with IDs. Use this to find screenshots.",
      {},
    ),
    tool(
      "list_files",
      "List visible filenames directly inside the requested local folder.",
      {},
    ),
    tool(
      "find_folders",
      "Locate directories by a short folder name without a path. Empty query lists direct subfolders.",
      { query: text },
    ),
  ];
  return tools;
}
export function catalog(task: string, commands: Command[]) {
  const text = { type: "string" };
  // Keep the small model focused on searches that can feed the next action.
  const copying = copyRequested(task);
  const tools = readTools().filter(({ function: fn }) => {
    if (fn.name === "list_files") return false;
    if (fn.name === "find_folders")
      return (
        !copying &&
        /\b(folders?|directories|directory|subfolders?)\b/i.test(task) &&
        /\b(find|locate|search|look|list|where|show)\b/i.test(task)
      );
    return true;
  });
  if (copying) {
    tools.push(
      tool(
        "duplicate_files",
        "Copy the requested files once using IDs from the latest result. Search before copying.",
        { ids: { type: "array", items: { type: "integer" } } },
      ),
    );
    return tools;
  }
  if (/\b(open|launch)\b/i.test(task))
    tools.push(
      tool(
        "open_file",
        "Open a local image, PDF, CSV, txt or md in its default app after confirmation.",
        { file: text },
      ),
    );
  if (/\b(inspect|details|size|check|modified|big)\b/i.test(task))
    tools.push(
      tool("file_details", "Check one file's size and modification time.", {
        file: text,
      }),
    );
  if (/\b(preview|read|contents)\b/i.test(task))
    tools.push(
      tool("preview_file", "Preview text or code in chat after confirmation.", {
        file: text,
      }),
    );
  if (/\b(rename|reanem)\b/i.test(task))
    tools.push(
      tool(
        "rename_file",
        "Rename one image or document. Keep the extension. Never overwrite.",
        { file: text, to: text },
      ),
    );
  if (
    /\b(create|make|start|write)\b/i.test(task) &&
    /\b(file|note|txt|md)\b/i.test(task)
  )
    tools.push(
      tool(
        "create_note",
        "Create a new plain .txt or .md note. Empty text is allowed.",
        { file: text, text },
      ),
    );
  if (
    /\b(create|make|start)\b/i.test(task) &&
    !/\b(notes?|txt|md)\b/i.test(task)
  )
    tools.push(
      tool("create_folder", "Make one folder in the selected directory.", {
        name: text,
      }),
    );
  if (
    /\b(add|append|put|replace|update|edit|change|write|correct|fix|insert|include|switch|set)\b/i.test(
      task,
    )
  )
    tools.push(
      tool(
        "edit_note",
        "Find a text or Markdown note. For append use an empty before. For replace specify exact original text. Put new text in after.",
        { query: text, before: text, after: text },
      ),
    );
  if (commands.length)
    tools.push(
      tool(
        "run_command",
        "Run one saved command by number. Pass only the variable part as input. " +
          commands.map((c, i) => i + 1 + ". " + c.name).join("; "),
        { command: { type: "integer" }, input: text },
      ),
    );
  return tools;
}
export type Tool = ReturnType<typeof tool>;
export type Call = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};
export type Turn = {
  role: "system" | "user" | "tool" | "assistant";
  content: string;
  tool_calls?: Call[];
  tool_call_id?: string;
};

export function decodeCall(raw: string, tools: Tool[], turn: number) {
  const result = JSON.parse(raw);
  if (!Array.isArray(result?.calls) || result.calls.length !== 1) return null;
  const fn = result.calls[0]?.function;
  const spec = tools.find((t) => t.function.name === fn?.name)?.function;
  if (!spec || typeof fn.arguments !== "string" || fn.arguments.length > 1800)
    return null;
  let args;
  try {
    args = JSON.parse(fn.arguments);
  } catch {
    return null;
  }
  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args) ||
    Object.keys(args).length !== spec.parameters.required.length ||
    !spec.parameters.required.every((k) => Object.hasOwn(args, k))
  )
    return null;
  const call: Call = {
    type: "function",
    id: "step" + turn,
    function: { name: spec.name, arguments: fn.arguments },
  };
  return { call, name: spec.name, args };
}
export function actionFor(
  name: string,
  args: Record<string, unknown>,
  menu: Command[],
  task: string,
) {
  switch (name) {
    case "create_folder":
      return intent(JSON.stringify({ kind: "create", value: args.name }), menu);
    case "edit_note":
      return intent(
        JSON.stringify({
          kind: "edit",
          value: args.query,
          before: args.before,
          after: args.after,
        }),
        menu,
        task,
      );
    case "run_command":
      return intent(
        JSON.stringify({ command: args.command, input: args.input }),
        menu,
      );
    default:
      throw Error("Unsupported action.");
  }
}
export function selectedNames(ids: unknown, names: string[]) {
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 10 ||
    new Set(ids).size !== ids.length ||
    !ids.every(
      (n) =>
        Number.isSafeInteger(n) && n >= 1 && n <= Math.min(names.length, 20),
    )
  )
    return null;
  return ids.map((n) => names[n - 1]);
}
export function screenshotName(name: string) {
  return /screen[\s_-]*(?:shot|capture)|snímek obrazovky|screenshot|bildschirmfoto|capture d[’']écran|snimak ekrana/i.test(
    name.normalize("NFC"),
  );
}
export function originals(names: string[]) {
  return names.filter(
    (n) =>
      !/[\\/]/.test(n) &&
      !/(?: copy(?: \d+)?| - copy(?: \(\d+\))?)\.[^.]+$/i.test(n),
  );
}
