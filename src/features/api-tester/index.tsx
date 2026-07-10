import { useEffect, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { json } from "@codemirror/lang-json";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  ipc,
  type ApiResponse,
  type HistoryEntry,
  type SavedRequest,
} from "../../lib/ipc";
import { formatBytes, formatRelative } from "../../lib/format";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];

type HeaderRow = { key: string; value: string };

function parseHeaders(jsonStr: string): HeaderRow[] {
  try {
    const pairs = JSON.parse(jsonStr) as [string, string][];
    return pairs.map(([key, value]) => ({ key, value }));
  } catch {
    return [];
  }
}

function prettyBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export default function ApiTesterView() {
  const [method, setMethod] = useState("GET");
  const [url, setUrl] = useState("");
  const [headers, setHeaders] = useState<HeaderRow[]>([]);
  const [body, setBody] = useState("");
  const [response, setResponse] = useState<ApiResponse | null>(null);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [showRespHeaders, setShowRespHeaders] = useState(false);
  const [saved, setSaved] = useState<SavedRequest[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sideTab, setSideTab] = useState<"saved" | "history">("saved");
  const [saveName, setSaveName] = useState("");

  useEffect(() => {
    refreshSide();
  }, []);

  function refreshSide() {
    ipc("api_saved_list").then(setSaved).catch(() => {});
    ipc("api_history_list").then(setHistory).catch(() => {});
  }

  async function send() {
    if (!url.trim()) return;
    setSending(true);
    setError("");
    setResponse(null);
    try {
      const result = await ipc("api_send", {
        req: {
          method,
          url: url.trim(),
          headers: headers
            .filter((h) => h.key.trim())
            .map((h) => [h.key, h.value] as [string, string]),
          body: body || null,
        },
      });
      setResponse(result);
    } catch (e) {
      setError(String(e));
    } finally {
      setSending(false);
      refreshSide();
    }
  }

  async function saveRequest() {
    if (!saveName.trim() || !url.trim()) return;
    try {
      await ipc("api_saved_create", {
        name: saveName.trim(),
        method,
        url: url.trim(),
        headers: JSON.stringify(
          headers.filter((h) => h.key.trim()).map((h) => [h.key, h.value]),
        ),
        body,
      });
      setSaveName("");
      refreshSide();
    } catch (e) {
      setError(String(e));
    }
  }

  function load(entry: { method: string; url: string; headers: string; body: string }) {
    setMethod(entry.method);
    setUrl(entry.url);
    setHeaders(parseHeaders(entry.headers));
    setBody(entry.body);
  }

  async function deleteSaved(id: number) {
    await ipc("api_saved_delete", { id }).catch(() => {});
    refreshSide();
  }

  const statusColor =
    response == null
      ? ""
      : response.status < 300
        ? "text-emerald-400"
        : response.status < 400
          ? "text-sky-400"
          : "text-red-400";

  return (
    <div className="flex h-full">
      <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-5">
        <h1 className="text-lg font-semibold text-zinc-100">API テスター</h1>

        <div className="flex gap-2">
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-sm text-zinc-200 outline-none"
          >
            {METHODS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="https://api.example.com/path"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-zinc-500"
          />
          <button
            onClick={send}
            disabled={sending || !url.trim()}
            className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {sending ? "送信中…" : "送信"}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <input
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="保存名"
            className="w-44 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none placeholder:text-zinc-600"
          />
          <button
            onClick={saveRequest}
            disabled={!saveName.trim() || !url.trim()}
            className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800 disabled:opacity-40"
          >
            リクエストを保存
          </button>
        </div>

        <section>
          <div className="mb-1.5 flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
              ヘッダー
            </h2>
            <button
              onClick={() => setHeaders([...headers, { key: "", value: "" }])}
              className="rounded border border-zinc-700 px-1.5 text-xs text-zinc-400 hover:bg-zinc-800"
            >
              +
            </button>
          </div>
          {headers.map((row, i) => (
            <div key={i} className="mb-1 flex gap-1.5">
              <input
                value={row.key}
                onChange={(e) =>
                  setHeaders(headers.map((h, j) => (j === i ? { ...h, key: e.target.value } : h)))
                }
                placeholder="Content-Type"
                spellCheck={false}
                className="w-56 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-200 outline-none placeholder:text-zinc-600"
              />
              <input
                value={row.value}
                onChange={(e) =>
                  setHeaders(headers.map((h, j) => (j === i ? { ...h, value: e.target.value } : h)))
                }
                placeholder="application/json"
                spellCheck={false}
                className="min-w-0 flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-200 outline-none placeholder:text-zinc-600"
              />
              <button
                onClick={() => setHeaders(headers.filter((_, j) => j !== i))}
                className="px-1 text-xs text-zinc-500 hover:text-red-400"
              >
                ✕
              </button>
            </div>
          ))}
        </section>

        <section>
          <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            ボディ
          </h2>
          <div className="overflow-hidden rounded-md border border-zinc-800">
            <CodeMirror
              value={body}
              onChange={setBody}
              extensions={[json()]}
              theme={oneDark}
              height="120px"
              basicSetup={{ lineNumbers: false, foldGutter: false }}
            />
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        {response && (
          <section className="flex min-h-0 flex-col gap-2">
            <div className="flex items-center gap-3 text-sm">
              <span className={`font-mono font-semibold ${statusColor}`}>
                {response.status} {response.status_text}
              </span>
              <span className="text-xs text-zinc-500">{response.elapsed_ms} ms</span>
              <span className="text-xs text-zinc-500">{formatBytes(response.size_bytes)}</span>
              <button
                onClick={() => setShowRespHeaders(!showRespHeaders)}
                className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800"
              >
                ヘッダー {showRespHeaders ? "▲" : "▼"} ({response.headers.length})
              </button>
              {response.body_truncated && (
                <span className="text-xs text-amber-400">⚠ 2MB で切り詰め表示</span>
              )}
            </div>
            {showRespHeaders && (
              <pre className="max-h-40 overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-400">
                {response.headers.map(([k, v]) => `${k}: ${v}`).join("\n")}
              </pre>
            )}
            <pre className="max-h-96 overflow-auto rounded-md border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-emerald-300/90">
              {prettyBody(response.body)}
            </pre>
          </section>
        )}
      </div>

      <aside className="flex w-72 shrink-0 flex-col border-l border-zinc-800">
        <div className="flex border-b border-zinc-800">
          {(["saved", "history"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setSideTab(tab)}
              className={`flex-1 py-2 text-xs ${
                sideTab === tab
                  ? "border-b-2 border-emerald-500 text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {tab === "saved" ? `保存済み (${saved.length})` : `履歴 (${history.length})`}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-2">
          {sideTab === "saved" &&
            (saved.length === 0 ? (
              <p className="p-2 text-xs text-zinc-600">保存済みリクエストはありません</p>
            ) : (
              saved.map((entry) => (
                <div
                  key={entry.id}
                  className="group mb-1 flex items-center rounded-md px-2 py-1.5 hover:bg-zinc-800/60"
                >
                  <button onClick={() => load(entry)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-xs font-medium text-zinc-200">{entry.name}</div>
                    <div className="truncate font-mono text-[10px] text-zinc-500">
                      {entry.method} {entry.url}
                    </div>
                  </button>
                  <button
                    onClick={() => deleteSaved(entry.id)}
                    className="hidden px-1 text-xs text-zinc-500 hover:text-red-400 group-hover:block"
                  >
                    ✕
                  </button>
                </div>
              ))
            ))}
          {sideTab === "history" && (
            <>
              {history.length > 0 && (
                <button
                  onClick={async () => {
                    await ipc("api_history_clear").catch(() => {});
                    refreshSide();
                  }}
                  className="mb-1 w-full rounded border border-zinc-800 py-1 text-[10px] text-zinc-500 hover:bg-zinc-800"
                >
                  履歴をクリア
                </button>
              )}
              {history.length === 0 ? (
                <p className="p-2 text-xs text-zinc-600">履歴はありません</p>
              ) : (
                history.map((entry) => (
                  <button
                    key={entry.id}
                    onClick={() => load(entry)}
                    className="mb-1 block w-full rounded-md px-2 py-1.5 text-left hover:bg-zinc-800/60"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[10px] text-zinc-400">{entry.method}</span>
                      <span
                        className={`font-mono text-[10px] ${
                          entry.status == null
                            ? "text-red-400"
                            : entry.status < 400
                              ? "text-emerald-400"
                              : "text-red-400"
                        }`}
                      >
                        {entry.status ?? "失敗"}
                      </span>
                      <span className="ml-auto text-[10px] text-zinc-600">
                        {formatRelative(entry.created_at)}
                      </span>
                    </div>
                    <div className="truncate font-mono text-[10px] text-zinc-500">{entry.url}</div>
                  </button>
                ))
              )}
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
