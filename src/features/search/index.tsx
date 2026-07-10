import { useState } from "react";
import { ipc, type SearchMatch } from "../../lib/ipc";

export default function SearchView() {
  const [mode, setMode] = useState<"text" | "file">("text");
  const [query, setQuery] = useState("");
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regex, setRegex] = useState(false);
  const [results, setResults] = useState<SearchMatch[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function search() {
    if (!query.trim()) return;
    setSearching(true);
    setError("");
    setNotice("");
    try {
      const matches =
        mode === "text"
          ? await ipc("search_text", { query, caseSensitive, regex })
          : await ipc("search_files", { query });
      setResults(matches);
      setSearched(true);
    } catch (e) {
      setError(String(e));
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function openFile(file: string) {
    try {
      const editor = await ipc("project_open_editor", { path: file });
      setNotice(`${editor} で開きました`);
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex h-full flex-col gap-3 p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">全文検索</h1>
        <div className="flex overflow-hidden rounded-md border border-zinc-700">
          {(["text", "file"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1 text-xs ${
                mode === m ? "bg-zinc-700 text-zinc-100" : "text-zinc-400 hover:bg-zinc-800"
              }`}
            >
              {m === "text" ? "テキスト" : "ファイル名"}
            </button>
          ))}
        </div>
        {notice && <span className="text-xs text-emerald-400">{notice}</span>}
      </div>

      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          placeholder={mode === "text" ? "検索するテキスト…" : "ファイル名の一部…"}
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 font-mono text-sm text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-zinc-500"
        />
        {mode === "text" && (
          <>
            <Toggle active={caseSensitive} onClick={() => setCaseSensitive(!caseSensitive)} title="大文字小文字を区別">
              Aa
            </Toggle>
            <Toggle active={regex} onClick={() => setRegex(!regex)} title="正規表現">
              .*
            </Toggle>
          </>
        )}
        <button
          onClick={search}
          disabled={searching || !query.trim()}
          className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
        >
          {searching ? "検索中…" : "検索"}
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      {searched && !error && (
        <div className="text-xs text-zinc-500">
          {results.length} 件{results.length >= 500 && "(上限で打ち切り)"}
        </div>
      )}

      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-4">
        {results.map((match, i) => (
          <li key={i}>
            <button
              onClick={() => openFile(match.file)}
              title="エディタで開く"
              className="block w-full rounded-md px-3 py-1.5 text-left hover:bg-zinc-800/60"
            >
              <div className="truncate font-mono text-xs text-sky-400">
                {match.file}
                {match.line_number > 0 && (
                  <span className="text-zinc-500">:{match.line_number}</span>
                )}
              </div>
              {match.line && (
                <div className="truncate font-mono text-xs text-zinc-300">{match.line}</div>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Toggle({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      className={`rounded-md border px-2.5 py-1.5 font-mono text-xs ${
        active
          ? "border-emerald-700 bg-emerald-950/50 text-emerald-300"
          : "border-zinc-700 text-zinc-400 hover:bg-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}
