import { useEffect, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { ipc, type TerminalDir } from "../../lib/ipc";
import { formatRelative } from "../../lib/format";

export default function TerminalView() {
  const [terminal, setTerminal] = useState<string | null>(null);
  const [dirs, setDirs] = useState<TerminalDir[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    ipc("terminal_detect").then(setTerminal).catch(() => setTerminal(null));
    refreshDirs();
  }, []);

  function refreshDirs() {
    ipc("terminal_recent_dirs").then(setDirs).catch((e) => setError(String(e)));
  }

  async function openTerminal(path: string) {
    setError("");
    try {
      await ipc("terminal_open", { path });
      refreshDirs();
    } catch (e) {
      setError(String(e));
    }
  }

  async function pickAndOpen() {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") await openTerminal(selected);
  }

  async function removeDir(path: string) {
    try {
      await ipc("terminal_dir_remove", { path });
      refreshDirs();
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">ターミナル</h1>
        <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 text-xs text-zinc-400">
          {terminal ? `検出: ${terminal}` : "ターミナル未検出($TERMINAL を設定してください)"}
        </span>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      <button
        onClick={pickAndOpen}
        className="w-fit rounded-md border border-zinc-700 bg-zinc-900 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-800"
      >
        📂 ディレクトリを選んで開く
      </button>

      <div>
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
          最近開いたディレクトリ
        </h2>
        {dirs.length === 0 ? (
          <p className="text-sm text-zinc-600">まだ履歴がありません</p>
        ) : (
          <ul className="space-y-1">
            {dirs.map((dir) => (
              <li
                key={dir.path}
                className="group flex items-center gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2"
              >
                <button
                  onClick={() => openTerminal(dir.path)}
                  className="min-w-0 flex-1 text-left"
                  title="ターミナルで開く"
                >
                  <div className="truncate font-mono text-sm text-zinc-200">{dir.path}</div>
                  <div className="text-[10px] text-zinc-500">
                    {dir.use_count} 回使用 · {formatRelative(dir.last_used_at)}
                  </div>
                </button>
                <button
                  onClick={() => removeDir(dir.path)}
                  title="履歴から削除"
                  className="hidden rounded px-1.5 text-xs text-zinc-500 hover:bg-zinc-700 hover:text-red-400 group-hover:block"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
