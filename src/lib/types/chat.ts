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
export type AudioTake = {
  id: number;
  prompt: string;
  seed: number;
  seconds: number;
  kind: "music" | "sfx";
  analysis: string;
};
export type MediaResult = {
  check?: { match: boolean; note: string };
  musicEngine?: import("../utils/toolPreferences").MusicEngine;
  soundLayer?: import("../utils/soundscape").SoundLayer;
  // IDs of unambiguous project characters used for this generation.
  portraitIds?: string[];
  score?: "Explore" | "Danger";
  transient?: string;
  tempo?: number;
  key?: string;
  language?: string;
  lyrics?: string;
  kind: "audio" | "image";
  id: number;
  prompt: string;
  seed: number;
};
export type Message = {
  continuation?: boolean;
  worldSources?: string[];
  worldEntryIds?: string[];
  undoEventId?: string;
  changesProject?: boolean;
  map?: import("../utils/maps").MapRecipe;
  media?: MediaResult;
  preferences?: import("../queries/intelligence").Preferences;
  timestamp?: number;
  parent?: string;
  branchAt?: number;
  bookmarked?: boolean;
  memoryIds?: number[];
  memoryConflicts?: string[];
  shareCreation?: boolean;
  ignoreMemory?: boolean;
  depth?: number;
  projectSources?: boolean;
  books?: number[];
  passages?: import("../queries/library").Passage[];
  audio?: AudioTake[];
  role: "user" | "assistant";
  content: string;
  model?: string;
  file?: string;
  images?: Picture[];
  guideRoute?: "overview" | "guide";
  cinder?: string;
  stopped?: boolean;
  stats?: import("../utils/inference").Stats;
  truncated?: boolean;
  interrupted?: boolean;
  /** Historical action results stay visible but are excluded from model context. */
  tool?: boolean;
};
export type RevisionRequest = {
  index: number;
  text?: string;
  extend?: boolean;
};
export type ChatSummary = {
  pinned?: boolean;
  archived?: boolean;
  hit?: number | null;
  preview?: string | null;
  project?: string;
  id: string;
  title: string;
};
export type Chat = ChatSummary & {
  messages: Message[];
};
export type Attachment = {
  bom?: boolean;
  audio?: AudioTake[];
  name: string;
  text: string;
  images?: Picture[];
  documents?: { name: string; text: string; bom?: boolean }[];
  coverage?: string;
  asText?: boolean;
};
export type Cinder = {
  model?: string;
  temperature?: number;
  noMemory?: boolean;
  avatar?: string;
  name: string;
  instruction: string;
  id?: string;
};
export type Panel =
  | "journal"
  | "action"
  | "home"
  | "appearance"
  | "palette"
  | "explore"
  | "offline"
  | "setup"
  | "news"
  | "settings"
  | "controls"
  | "data"
  | "guide"
  | "conversation"
  | "memories"
  | "edit-project"
  | "task-review"
  | "workspace"
  | "projects"
  | "library"
  | "audio-revision"
  | "revision"
  | "studio"
  | "canvas"
  | "models"
  | "cinders"
  | "delete"
  | "voice"
  | null;
