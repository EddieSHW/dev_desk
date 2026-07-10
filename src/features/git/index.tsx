import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ipc, type FileEntry, type RepoStatus } from "../../lib/ipc";
import { formatRelative } from "../../lib/format";
import { useAppStore } from "../../stores/appStore";

const CHANGE_LABELS: Record<string, string> = {
  new: "追加",
  modified: "変更",
  deleted: "削除",
  renamed: "改名",
  typechange: "種別変更",
};

export default function GitView() {
  const repoPath = useAppStore((s) => s.gitRepoPath);
  const openGitView = useAppStore((s) => s.openGitView);
  const [status, setStatus] = useState<RepoStatus | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (repoPath) refresh(repoPath);
  }, [repoPath]);

  async function refresh(path: string) {
    setLoading(true);
    setError("");
    try {
      setStatus(await ipc("git_status", { path }));
    } catch (e) {
      setError(String(e));
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }

  async function pickRepo() {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") openGitView(selected);
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">Git</h1>
        <button
          onClick={pickRepo}
          className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
        >
          リポジトリを選択
        </button>
        {repoPath && (
          <button
            onClick={() => refresh(repoPath)}
            disabled={loading}
            className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-50"
          >
            {loading ? "取得中…" : "更新"}
          </button>
        )}
        <span className="truncate font-mono text-xs text-zinc-500">{repoPath}</span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      {!repoPath && !error && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-zinc-500">
          <span className="text-4xl">🌿</span>
          <p className="text-sm">
            リポジトリを選択するか、プロジェクト一覧の 🌿 から開いてください
          </p>
        </div>
      )}

      {status && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="emerald">
              {status.detached ? `HEAD(detached): ${status.branch ?? "?"}` : status.branch ?? "(ブランチなし)"}
            </Badge>
            {status.upstream && <Badge color="zinc">↔ {status.upstream}</Badge>}
            {status.ahead > 0 && <Badge color="sky">↑ {status.ahead} ahead</Badge>}
            {status.behind > 0 && <Badge color="amber">↓ {status.behind} behind</Badge>}
            {status.staged.length + status.unstaged.length + status.untracked.length === 0 && (
              <Badge color="zinc">クリーン ✓</Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <FileSection title={`ステージ済み (${status.staged.length})`} entries={status.staged} accent="text-emerald-400" />
            <FileSection title={`未ステージ (${status.unstaged.length})`} entries={status.unstaged} accent="text-amber-400" />
            <FileSection title={`未追跡 (${status.untracked.length})`} entries={status.untracked} accent="text-zinc-400" />
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              直近のコミット
            </div>
            <ul className="divide-y divide-zinc-800/60">
              {status.commits.map((commit) => (
                <li key={commit.id} className="flex items-baseline gap-3 px-4 py-2">
                  <code className="shrink-0 text-xs text-sky-400">{commit.id}</code>
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-200">
                    {commit.summary}
                  </span>
                  <span className="shrink-0 text-xs text-zinc-500">
                    {commit.author} · {formatRelative(commit.time)}
                  </span>
                </li>
              ))}
              {status.commits.length === 0 && (
                <li className="px-4 py-3 text-sm text-zinc-600">コミットがありません</li>
              )}
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function Badge({ color, children }: { color: "emerald" | "sky" | "amber" | "zinc"; children: React.ReactNode }) {
  const colors = {
    emerald: "border-emerald-800 bg-emerald-950/50 text-emerald-300",
    sky: "border-sky-800 bg-sky-950/50 text-sky-300",
    amber: "border-amber-800 bg-amber-950/50 text-amber-300",
    zinc: "border-zinc-700 bg-zinc-900 text-zinc-300",
  };
  return (
    <span className={`rounded-full border px-3 py-1 font-mono text-xs ${colors[color]}`}>
      {children}
    </span>
  );
}

function FileSection({
  title,
  entries,
  accent,
}: {
  title: string;
  entries: FileEntry[];
  accent: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900">
      <div className="border-b border-zinc-800 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {title}
      </div>
      <ul className="max-h-56 overflow-y-auto p-2">
        {entries.map((entry) => (
          <li key={entry.path} className="flex items-center gap-2 rounded px-2 py-1">
            <span className={`w-14 shrink-0 text-[10px] ${accent}`}>
              {CHANGE_LABELS[entry.change] ?? entry.change}
            </span>
            <span className="truncate font-mono text-xs text-zinc-300">{entry.path}</span>
          </li>
        ))}
        {entries.length === 0 && <li className="px-2 py-1 text-xs text-zinc-600">なし</li>}
      </ul>
    </div>
  );
}
