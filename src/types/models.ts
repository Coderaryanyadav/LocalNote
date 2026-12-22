// Pure frontend domain types for LocalNote. No sample or mock data.

export type DocKind = "document" | "note";

export interface Doc {
  id: string;
  title: string;
  kind: DocKind;
  folderId: string;
  content: string;
  contentPath?: string;
  updatedLabel: string;
  starred?: boolean;
  isPrivate?: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
}

export interface SampleWorkspace {
  id: string;
  name: string;
  detail: string;
}

export interface SourceRef {
  id: string;
  title: string;
  kind: "note" | "task";
  docId?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceRef[];
  isPreview?: boolean;
  undoEdit?: { docId: string; docTitle: string; previousContent: string };
}

export interface Conversation {
  id: string;
  title: string;
  updatedLabel: string;
  messages: ChatMessage[];
}

export interface SuggestedAction {
  id: string;
  label: string;
  prompt: string;
}

export interface ModelOption {
  id: string;
  label: string;
  meta: string;
}
