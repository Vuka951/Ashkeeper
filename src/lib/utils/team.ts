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
