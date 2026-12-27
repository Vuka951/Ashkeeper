import type { Task } from "./plan";

// Explicit, text-only collaboration. A generated answer can never add a tool,
// request file access or expand the number of steps.
export function teamPlan(request: string): Task[] | undefined {
  const goal = request
    .trim()
    .match(
      /^(?:\/team\s+|(?:please )?work as a team (?:on |to )?)([\s\S]+)$/i,
    )?.[1]
    ?.trim();
  if (!goal) return;
  const writer =
    /\b(?:program|code|function|tests?|debug|typescript|python|rust|javascript|sql|refactor|algorithm)\b/i.test(
      goal,
    )
      ? "Developer"
      : /\b(?:story|scene|dialogue|fiction|novel|poem|letter)\b/i.test(goal)
        ? "Author"
        : /\b(?:encounter|campaign|npc|adventure)\b/i.test(goal)
          ? "Dungeon Master"
          : "Researcher";
  const step = (expert: string, task: string): Task => ({
    type: "text",
    expert,
    seconds: 1,
    prompt: task + "\nGoal: " + goal,
  });
  return [
    step(
      "Researcher",
      "List constraints, assumptions and acceptance checks in a short plan. Use only supplied facts.",
    ),
    step(
      writer,
      "Produce a first draft following the plan. Clearly mark untested claims.",
    ),
    step(
      "Researcher",
      "Check the draft against each requirement and look for counterexamples. List concrete corrections. Do not claim to have run tests.",
    ),
    step(
      writer,
      "Deliver a self-contained final answer using the draft and review. Resolve omissions and label any remaining uncertainty.",
    ),
  ];
}

// Give every result space, including the original brief, even after a verbose
// draft. Only carry text and public descriptions into the next local call.
export function handoff(
  tasks: Task[],
  done: import("../queries/creative").Output[],
) {
  if (!done.length) return "";
  const count = Math.min(done.length, 12);
  const space = Math.floor(5000 / count);
  return done
    .slice(0, count)
    .map((output, i) => {
      const label =
        "Step " +
        (i + 1) +
        " · " +
        (tasks[i]?.expert || tasks[i]?.type || "result").slice(0, 40);
      const description = output.map
        ? [
            output.map.theme,
            output.map.layout,
            ...(output.map.network?.nodes ?? [])
              .filter((n) => !n.secret)
              .slice(0, 10)
              .map((n) => n.label),
          ].join(", ")
        : output.media
          ? [
              output.media.kind + " description",
              output.media.prompt,
              output.audio?.[0] && output.audio[0].seconds + " seconds",
              output.media.check &&
                (output.media.check.match
                  ? "Visual check: "
                  : "Possible mismatch: ") + output.media.check.note,
            ]
              .filter(Boolean)
              .join(" · ")
          : output.content;
      const budget = space - label.length - 5;
      const cut = Math.floor(budget * 0.6);
      return (
        label +
        "\n" +
        (description.length > budget
          ? description.slice(0, cut) + " … " + description.slice(cut - budget)
          : description)
      );
    })
    .join("\n");
}

// Validate the returned payload before a later step can rely on it. A media
// description alone does not demonstrate a successful render.
export function verifyOutput(
  task: Task,
  result: import("../queries/creative").Output,
) {
  let ok = !!result.content.trim();
  switch (task.type) {
    case "image":
      ok = ok && result.media?.kind === "image" && !!result.images?.[0]?.png;
      break;
    case "song":
    case "music":
    case "sfx": {
      const take = result.audio?.[0];
      ok =
        ok &&
        result.media?.kind === "audio" &&
        !!take &&
        take.id === result.media.id &&
        Number.isFinite(take.seconds) &&
        take.seconds > 0 &&
        take.kind === (task.type === "sfx" ? "sfx" : "music");
      break;
    }
    case "map":
      ok =
        ok &&
        (!!result.map ||
          (result.media?.kind === "image" && !!result.images?.[0]?.png));
      break;
    case "project":
      ok = ok && !!result.projectId;
      break;
    case "world":
      ok = ok && !!(result.changesProject || result.undoEventId);
      break;
  }
  if (!ok)
    throw Error(
      "Incomplete " +
        task.type +
        " result. Check the local output before retrying this step.",
    );
}
