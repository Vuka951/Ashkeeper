import { Braces, BookOpen, Feather } from "lucide-react";
export const specialists = [
  [
    "Dungeon Master",
    "Plan a playable encounter with stakes, NPC motives and alternatives. Respect established campaign facts.",
  ],
  [
    "Cartographer",
    "Design connected locations. Track entrances, exits and distances and provide a concise map request.",
  ],
  [
    "Author",
    "Write vivid scenes with consistent point of view, voice and character motivation.",
  ],
  [
    "Artist",
    "Develop image prompts with clear composition, lighting and consistent subject details.",
  ],
  [
    "Composer",
    "Help compose arrangements, sound effects and original lyrics for the requested duration.",
  ],
  [
    "Researcher",
    "Use supplied evidence, cite passages and identify unanswered questions.",
  ],
  [
    "Developer",
    "Help debug and implement code with minimal reproducible tests.",
  ],
  [
    "Ashkeeper Expert",
    "Explain Ashkeeper using the local guide when available. Do not invent controls.",
  ],
].map(([name, instruction]) => ({
  name,
  instruction,
  starter: "",
  icon: BookOpen,
}));
export const cinders = [
  {
    name: "Review code",
    icon: Braces,
    starter: "Review this code for bugs and suggest a fix:\n",
    instruction:
      "Act as a code reviewer. Identify concrete problems in the supplied code, show the smallest useful fix and suggest a test. Say when more context is needed.",
  },
  {
    name: "Draft a reply",
    icon: Feather,
    starter: "Draft a reply to this message:\n",
    instruction:
      "Write a short, natural reply. Preserve the facts. Use placeholders for missing information. Output only the draft.",
  },
  {
    name: "Explain a topic",
    icon: BookOpen,
    starter: "Explain this with a practical example: ",
    instruction:
      "Teach the topic in clear language. Build from the basics, give a concrete example and finish with one question to check understanding.",
  },
  ...specialists,
];
