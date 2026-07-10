import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ipc, type Project } from "../../lib/ipc";
import { formatRelative } from "../../lib/format";
import { useAppStore } from "../../stores/appStore";

export default function ProjectsView() {
  const [roots, setRoots] = useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const openGitView = useAppStore((s) => s.openGitView);

  useEffect(() => {
    refreshRoots().then((hasRoots) => {
      if (hasRoots) scan();
    });
  }, []);

  async function refreshRoots(): Promise<boolean> {
    try {
      const list = await ipc("projects_roots_list");
      setRoots(list);
      return list.length > 0;
    } catch (e) {
      setError(String(e));
      return false;
    }
  }

  async function scan() {
    setScanning(true);
    setError("");
    try {
      setProjects(await ipc("projects_scan"));
    } catch (e) {
      setError(String(e));
    } finally {
      setScanning(false);
    }
  }

  async function addRoot() {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected !== "string") return;
    try {
      await ipc("projects_roots_add", { path: selected });
      await refreshRoots();
      await scan();
    } catch (e) {
      setError(String(e));
    }
  }

  async function removeRoot(path: string) {
    try {
      await ipc("projects_roots_remove", { path });
      await refreshRoots();
      await scan();
    } catch (e) {
      setError(String(e));
    }
  }

  async function openTerminal(path: string) {
    setNotice("");
    try {
      await ipc("terminal_open", { path });
    } catch (e) {
      setError(String(e));
    }
  }

  async function openEditor(path: string) {
    setNotice("");
    try {
      const editor = await ipc("project_open_editor", { path });
      setNotice(`${editor} で開きました`);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">プロジェクト</h1>
        <button
          onClick={scan}
          disabled={scanning}
          className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
        >
          {scanning ? "スキャン中…" : "再スキャン"}
        </button>
        <span className="text-xs text-zinc-500">{projects.length} 件</span>
        {notice && <span className="text-xs text-emerald-400">{notice}</span>}
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            スキャン対象ディレクトリ
          </h2>
          <button
            onClick={addRoot}
            className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            + 追加
          </button>
        </div>
        {roots.length === 0 ? (
          <p className="text-sm text-zinc-600">
            スキャン対象を追加してください(例: ~/projects)
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {roots.map((root) => (
              <li
                key={root}
                className="flex items-center gap-1.5 rounded-full border border-zinc-700 px-3 py-1 font-mono text-xs text-zinc-300"
              >
                {root}
                <button
                  onClick={() => removeRoot(root)}
                  title="削除"
                  className="text-zinc-500 hover:text-red-400"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul className="space-y-1.5">
        {projects.map((project) => (
          <li
            key={project.path}
            className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="truncate text-sm font-medium text-zinc-100">
                  {project.name}
                </span>
                {project.branch && (
                  <span className="shrink-0 font-mono text-xs text-emerald-400/80">
                    {project.branch}
                  </span>
                )}
                <span className="shrink-0 text-xs text-zinc-500">
                  {formatRelative(project.last_commit_at)}
                </span>
              </div>
              <div className="truncate text-xs text-zinc-500">
                {project.last_commit_summary ?? project.path}
              </div>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <RowButton onClick={() => openTerminal(project.path)} title="ターミナルで開く">
                💻
              </RowButton>
              <RowButton onClick={() => openEditor(project.path)} title="エディタで開く">
                ✏️
              </RowButton>
              <RowButton onClick={() => openGitView(project.path)} title="Git 状態を見る">
                🌿
              </RowButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RowButton({
  onClick,
  title,
  children,
}: {
  onClick: () => void;
  title: string;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="rounded-md border border-zinc-700 px-2 py-1 text-sm hover:bg-zinc-800"
    >
      {children}
    </button>
  );
}
