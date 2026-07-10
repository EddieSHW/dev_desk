import { useMemo, useState } from "react";
import { decodeJwt, extractTimes, isExpired } from "./decode";

const CLAIM_LABELS: Record<string, string> = {
  exp: "有効期限 (exp)",
  iat: "発行日時 (iat)",
  nbf: "有効開始 (nbf)",
};

export default function JwtView() {
  const [token, setToken] = useState("");

  const result = useMemo(() => {
    if (!token.trim()) return null;
    try {
      return { decoded: decodeJwt(token), error: null };
    } catch (e) {
      return { decoded: null, error: (e as Error).message };
    }
  }, [token]);

  const expired = result?.decoded ? isExpired(result.decoded.payload) : null;
  const times = result?.decoded ? extractTimes(result.decoded.payload) : [];

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <h1 className="text-lg font-semibold text-zinc-100">JWT デコーダ</h1>
      <textarea
        value={token}
        onChange={(e) => setToken(e.target.value)}
        placeholder="ここに JWT を貼り付け (eyJ...)"
        spellCheck={false}
        className="h-28 shrink-0 resize-none rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs text-zinc-200 outline-none placeholder:text-zinc-600 focus:border-zinc-600"
      />

      {result?.error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {result.error}
        </div>
      )}

      {result?.decoded && (
        <div className="flex flex-col gap-4">
          {expired !== null && (
            <div
              className={`rounded-lg px-4 py-2.5 text-sm ${
                expired
                  ? "border border-red-900/60 bg-red-950/40 text-red-300"
                  : "border border-emerald-900/60 bg-emerald-950/40 text-emerald-300"
              }`}
            >
              {expired ? "⚠️ このトークンは期限切れです" : "✓ このトークンは有効期限内です"}
            </div>
          )}

          {times.length > 0 && (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
              {times.map((t) => (
                <div key={t.claim} className="rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-3">
                  <div className="text-xs text-zinc-500">{CLAIM_LABELS[t.claim]}</div>
                  <div className="mt-1 text-sm text-zinc-200">{t.date.toLocaleString()}</div>
                  <div className="text-xs text-zinc-500">{t.epoch}</div>
                </div>
              ))}
            </div>
          )}

          <JsonCard title="Header" value={result.decoded.header} />
          <JsonCard title="Payload" value={result.decoded.payload} />
          <div className="rounded-lg border border-zinc-800 bg-zinc-900">
            <div className="border-b border-zinc-800 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Signature (未検証)
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-xs break-all whitespace-pre-wrap text-zinc-400">
              {result.decoded.signature}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function JsonCard({ title, value }: { title: string; value: Record<string, unknown> }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{title}</span>
        <button
          onClick={() => navigator.clipboard.writeText(JSON.stringify(value, null, 2))}
          className="rounded px-2 py-0.5 text-xs text-zinc-500 hover:bg-zinc-800 hover:text-zinc-300"
        >
          コピー
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs text-emerald-300/90">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}
