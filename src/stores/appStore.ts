import { create } from "zustand";

export const VIEW_IDS = [
  "clipboard",
  "projects",
  "notes",
  "search",
  "api-tester",
  "docker",
  "git",
  "terminal",
  "markdown",
  "jwt",
] as const;

export type ViewId = (typeof VIEW_IDS)[number];

interface AppState {
  activeView: ViewId;
  // 一度表示したビューはマウントを維持して状態を保つ
  visitedViews: ViewId[];
  // Git ビューが表示するリポジトリ(プロジェクト一覧からの連携用)
  gitRepoPath: string | null;
  setActiveView: (view: ViewId) => void;
  openGitView: (repoPath: string) => void;
}

export const useAppStore = create<AppState>((set) => {
  const visit = (state: AppState, view: ViewId) => ({
    activeView: view,
    visitedViews: state.visitedViews.includes(view)
      ? state.visitedViews
      : [...state.visitedViews, view],
  });
  return {
    activeView: "notes",
    visitedViews: ["notes"],
    gitRepoPath: null,
    setActiveView: (view) => set((state) => visit(state, view)),
    openGitView: (repoPath) =>
      set((state) => ({ ...visit(state, "git"), gitRepoPath: repoPath })),
  };
});
