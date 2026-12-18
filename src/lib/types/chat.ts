import type { Scene } from "../queries/useCanvas";
export type Model = {
  id: string;
  name: string;
  size: number;
  thinking: boolean;
};
export type Picture = {
  id: string;
  name: string;
  thumb: string;
  png?: string;
  canvas?: {
    description: string;
    prompt: string;
    settings: string;
    scene?: Scene;
  };
};
export type Message = {
  role: "user" | "assistant";
  content: string;
  model?: string;
  file?: string;
  images?: Picture[];
  cinder?: string;
  stopped?: boolean;
  /** Historical action results stay visible but are excluded from model context. */
  tool?: boolean;
};
export type Chat = { id: string; title: string; messages: Message[] };
export type Attachment = {
  name: string;
  text: string;
  images?: Picture[];
  asText?: boolean;
};
export type Cinder = { name: string; instruction: string; id?: string };
export type Panel =
  | "revision"
  | "studio"
  | "canvas"
  | "models"
  | "cinders"
  | "delete"
  | "voice"
  | null;
