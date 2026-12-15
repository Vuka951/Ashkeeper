import type { Plan } from "../utils/plan";
export type Model = {
  id: string;
  name: string;
  size: number;
  thinking: boolean;
};
export type Message = {
  role: "user" | "assistant";
  content: string;
  model?: string;
  file?: string;
  cinder?: string;
  stopped?: boolean;
  tool?: boolean;
};
export type Chat = { id: string; title: string; messages: Message[] };
export type Attachment = { name: string; text: string };
export type Cinder = { name: string; instruction: string; id?: string };
export type Workflow = {
  id: string;
  name: string;
  steps: Cinder[];
  files?: Plan[];
};
export type Panel =
  "models" | "cinders" | "delete" | "voice" | "workflows" | null;
