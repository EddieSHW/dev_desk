import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { ipc, type ClipboardItem } from "../../lib/ipc";
import { formatRelative } from "../../lib/format";

export default function ClipboardView() {
  const [items, setItems] = useState<ClipboardItem[]>([]);
  const [watcherError, setWatcherError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    refresh();
    ipc("clipboard_watcher_status").then(setWatcherError).catch(() => {});
    const unlisten = listen("clipboard://changed", refresh);
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);

  function refresh() {
    ipc("clipboard_list").then(setItems).catch((e) => setError(String(e)));
  }

  async function copy(id: number) {
    try {
      await ipc("clipboard_copy", { id });
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch (e) {
      setError(String(e));
    }
  }

  async function togglePin(item: ClipboardItem) {
    await ipc("clipboard_pin", { id: item.id, pinned: !item.pinned }).catch((e) =>
      setError(String(e)),
    );
    refresh();
  }

  async function remove(id: number) {
    await ipc("clipboard_delete", { id }).catch((e) => setError(String(e)));
    refresh();
  }

  async function clearAll() {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    await ipc("clipboard_clear").catch((e) => setError(String(e)));
    refresh();
  }

  const visible = filter
    ? items.filter((i) => i.content.toLowerCase().includes(filter.toLowerCase()))
    : items;

  return (
    <div className="flex h-full flex-col gap-3 p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">クリップボード履歴</h1>
        <span className="text-xs text-zinc-500">{items.length} 件</span>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="絞り込み…"
          className="ml-auto w-56 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1 text-xs text-zinc-200 outline-none placeholder:text-zinc-600"
        />
        <button
          onClick={clearAll}
          className={`rounded-md border px-2.5 py-1 text-xs ${
            confirmClear
              ? "border-red-700 bg-red-950/60 text-red-300"
              : "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
          }`}
        >
          {confirmClear ? "本当にクリア?(ピン留め以外)" : "履歴をクリア"}
        </button>
      </div>

      {watcherError && (
        <div className="rounded-lg border border-amber-900/60 bg-amber-950/40 px-4 py-2.5 text-sm text-amber-300">
          ⚠ 監視が動作していません: {watcherError}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pb-4">
        {visible.length === 0 && (
          <li className="pt-10 text-center text-sm text-zinc-600">
            {items.length === 0
              ? "まだ履歴がありません。何かをコピーするとここに表示されます"
              : "絞り込みに一致する項目がありません"}
          </li>
        )}
        {visible.map((item) => (
          <li
            key={item.id}
            className={`group flex items-start gap-2 rounded-lg border px-3 py-2 ${
              item.pinned
                ? "border-amber-800/60 bg-amber-950/20"
                : "border-zinc-800 bg-zinc-900"
            }`}
          >
            <button
              onClick={() => copy(item.id)}
              title="クリックで再コピー"
              className="min-w-0 flex-1 text-left"
            >
              <pre className="max-h-24 overflow-hidden whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-zinc-200">
                {item.content.length > 400 ? `${item.content.slice(0, 400)}…` : item.content}
              </pre>
              <div className="mt-1 text-[10px] text-zinc-500">
                {copiedId === item.id ? (
                  <span className="text-emerald-400">✓ コピーしました</span>
                ) : (
                  <>
                    {item.content.length} 文字 · {formatRelative(item.created_at)}
                  </>
                )}
              </div>
            </button>
            <div className="flex shrink-0 flex-col gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              <button
                onClick={() => togglePin(item)}
                title={item.pinned ? "ピン解除" : "ピン留め"}
                className={`rounded px-1.5 py-0.5 text-xs hover:bg-zinc-700 ${
                  item.pinned ? "text-amber-400" : "text-zinc-500"
                }`}
              >
                📌
              </button>
              <button
                onClick={() => remove(item.id)}
                title="削除"
                className="rounded px-1.5 py-0.5 text-xs text-zinc-500 hover:bg-zinc-700 hover:text-red-400"
              >
                ✕
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
