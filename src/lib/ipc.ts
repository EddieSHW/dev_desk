import { invoke } from "@tauri-apps/api/core";

export interface Note {
  id: number;
  title: string;
  body: string;
  updated_at: number;
}

export interface TerminalDir {
  path: string;
  use_count: number;
  last_used_at: number;
}

export interface Project {
  path: string;
  name: string;
  branch: string | null;
  last_commit_at: number;
  last_commit_summary: string | null;
}

export interface FileEntry {
  path: string;
  change: string;
}

export interface CommitInfo {
  id: string;
  summary: string;
  author: string;
  time: number;
}

export interface RepoStatus {
  path: string;
  branch: string | null;
  detached: boolean;
  upstream: string | null;
  ahead: number;
  behind: number;
  staged: FileEntry[];
  unstaged: FileEntry[];
  untracked: FileEntry[];
  commits: CommitInfo[];
}

export interface ApiRequestInput {
  method: string;
  url: string;
  headers: [string, string][];
  body: string | null;
}

export interface ApiResponse {
  status: number;
  status_text: string;
  headers: [string, string][];
  body: string;
  body_truncated: boolean;
  elapsed_ms: number;
  size_bytes: number;
}

export interface SavedRequest {
  id: number;
  name: string;
  method: string;
  url: string;
  headers: string;
  body: string;
}

export interface HistoryEntry {
  id: number;
  method: string;
  url: string;
  headers: string;
  body: string;
  status: number | null;
  created_at: number;
}

export interface ClipboardItem {
  id: number;
  content: string;
  pinned: boolean;
  created_at: number;
}

export interface ContainerInfo {
  id: string;
  name: string;
  image: string;
  state: string;
  status: string;
  ports: string[];
}

export interface ImageInfo {
  id: string;
  tags: string[];
  size: number;
  created: number;
}

export interface SearchMatch {
  file: string;
  line_number: number;
  line: string;
}

// Tauri コマンド呼び出しの型付きラッパー。
// コマンド名と引数・戻り値の対応はこのファイルに集約する。
export interface IpcCommands {
  notes_list: { args: Record<string, never>; result: Note[] };
  notes_create: { args: { title: string }; result: Note };
  notes_update: {
    args: { id: number; title: string; body: string };
    result: null;
  };
  notes_delete: { args: { id: number }; result: null };
  file_read_text: { args: { path: string }; result: string };
  file_write_text: { args: { path: string; content: string }; result: null };
  terminal_detect: { args: Record<string, never>; result: string | null };
  terminal_open: { args: { path: string }; result: null };
  terminal_recent_dirs: { args: Record<string, never>; result: TerminalDir[] };
  terminal_dir_remove: { args: { path: string }; result: null };
  projects_roots_list: { args: Record<string, never>; result: string[] };
  projects_roots_add: { args: { path: string }; result: null };
  projects_roots_remove: { args: { path: string }; result: null };
  projects_scan: { args: Record<string, never>; result: Project[] };
  project_open_editor: { args: { path: string }; result: string };
  git_status: { args: { path: string }; result: RepoStatus };
  api_send: { args: { req: ApiRequestInput }; result: ApiResponse };
  api_history_list: { args: Record<string, never>; result: HistoryEntry[] };
  api_history_clear: { args: Record<string, never>; result: null };
  api_saved_list: { args: Record<string, never>; result: SavedRequest[] };
  api_saved_create: {
    args: {
      name: string;
      method: string;
      url: string;
      headers: string;
      body: string;
    };
    result: number;
  };
  api_saved_delete: { args: { id: number }; result: null };
  clipboard_watcher_status: { args: Record<string, never>; result: string | null };
  clipboard_list: { args: Record<string, never>; result: ClipboardItem[] };
  clipboard_copy: { args: { id: number }; result: null };
  clipboard_pin: { args: { id: number; pinned: boolean }; result: null };
  clipboard_delete: { args: { id: number }; result: null };
  clipboard_clear: { args: Record<string, never>; result: null };
  docker_ping: { args: Record<string, never>; result: string };
  docker_containers: { args: Record<string, never>; result: ContainerInfo[] };
  docker_start: { args: { id: string }; result: null };
  docker_stop: { args: { id: string }; result: null };
  docker_restart: { args: { id: string }; result: null };
  docker_logs: { args: { id: string; tail: number }; result: string };
  docker_images: { args: Record<string, never>; result: ImageInfo[] };
  search_text: {
    args: { query: string; caseSensitive: boolean; regex: boolean };
    result: SearchMatch[];
  };
  search_files: { args: { query: string }; result: SearchMatch[] };
}

export function ipc<K extends keyof IpcCommands>(
  command: K,
  ...args: IpcCommands[K]["args"] extends Record<string, never>
    ? []
    : [IpcCommands[K]["args"]]
): Promise<IpcCommands[K]["result"]> {
  return invoke(command, args[0] as Record<string, unknown> | undefined);
}
