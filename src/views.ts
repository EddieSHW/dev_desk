import type { ComponentType } from "react";
import type { ViewId } from "./stores/appStore";
import ClipboardView from "./features/clipboard";
import ProjectsView from "./features/projects";
import NotesView from "./features/notes";
import SearchView from "./features/search";
import ApiTesterView from "./features/api-tester";
import DockerView from "./features/docker";
import GitView from "./features/git";
import TerminalView from "./features/terminal";
import MarkdownView from "./features/markdown";
import JwtView from "./features/jwt";

export interface ViewDef {
  id: ViewId;
  label: string;
  icon: string;
  component: ComponentType;
}

// サイドバーの表示順。Ctrl+1〜9,0 のショートカットもこの順に割り当てる
export const VIEWS: ViewDef[] = [
  { id: "notes", label: "スクラッチノート", icon: "📝", component: NotesView },
  { id: "clipboard", label: "クリップボード", icon: "📋", component: ClipboardView },
  { id: "projects", label: "プロジェクト", icon: "🗂️", component: ProjectsView },
  { id: "search", label: "全文検索", icon: "🔍", component: SearchView },
  { id: "api-tester", label: "API テスター", icon: "🌐", component: ApiTesterView },
  { id: "docker", label: "Docker", icon: "🐳", component: DockerView },
  { id: "git", label: "Git", icon: "🌿", component: GitView },
  { id: "terminal", label: "ターミナル", icon: "💻", component: TerminalView },
  { id: "markdown", label: "Markdown", icon: "📄", component: MarkdownView },
  { id: "jwt", label: "JWT", icon: "🔑", component: JwtView },
];
