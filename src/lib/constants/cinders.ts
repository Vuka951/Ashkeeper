import { Braces, BookOpen, Feather } from "lucide-react";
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
];
