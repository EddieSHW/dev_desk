import { useEffect, useRef, useState } from "react";
import { ipc, type ContainerInfo, type ImageInfo } from "../../lib/ipc";
import { formatBytes, formatRelative } from "../../lib/format";

export default function DockerView() {
  const [version, setVersion] = useState<string | null>(null);
  const [connError, setConnError] = useState("");
  const [containers, setContainers] = useState<ContainerInfo[]>([]);
  const [images, setImages] = useState<ImageInfo[]>([]);
  const [showImages, setShowImages] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<string | null>(null);
  const [logTarget, setLogTarget] = useState<ContainerInfo | null>(null);
  const [logs, setLogs] = useState("");
  const [follow, setFollow] = useState(false);
  const followTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    connect();
    return () => stopFollow();
  }, []);

  async function connect() {
    setConnError("");
    try {
      setVersion(await ipc("docker_ping"));
      await refresh();
    } catch (e) {
      setVersion(null);
      setConnError(String(e));
    }
  }

  async function refresh() {
    try {
      setContainers(await ipc("docker_containers"));
      setImages(await ipc("docker_images"));
    } catch (e) {
      setError(String(e));
    }
  }

  async function act(action: "start" | "stop" | "restart", container: ContainerInfo) {
    const key = `${action}:${container.id}`;
    // stop/restart は誤操作防止のため2段階クリック
    if (action !== "start" && confirmAction !== key) {
      setConfirmAction(key);
      setTimeout(() => setConfirmAction((c) => (c === key ? null : c)), 3000);
      return;
    }
    setConfirmAction(null);
    setBusyId(container.id);
    setError("");
    try {
      await ipc(`docker_${action}`, { id: container.id });
      await refresh();
    } catch (e) {
      setError(String(e));
    } finally {
      setBusyId(null);
    }
  }

  async function openLogs(container: ContainerInfo) {
    setLogTarget(container);
    setLogs("読み込み中…");
    await fetchLogs(container.id);
  }

  async function fetchLogs(id: string) {
    try {
      setLogs((await ipc("docker_logs", { id, tail: 200 })) || "(ログなし)");
    } catch (e) {
      setLogs(String(e));
    }
  }

  function toggleFollow() {
    if (follow) {
      stopFollow();
    } else if (logTarget) {
      setFollow(true);
      followTimer.current = setInterval(() => fetchLogs(logTarget.id), 2000);
    }
  }

  function stopFollow() {
    setFollow(false);
    if (followTimer.current) {
      clearInterval(followTimer.current);
      followTimer.current = null;
    }
  }

  function closeLogs() {
    stopFollow();
    setLogTarget(null);
    setLogs("");
  }

  if (connError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <span className="text-4xl">🐳</span>
        <p className="max-w-md text-sm text-zinc-400">{connError}</p>
        <button
          onClick={connect}
          className="rounded-md border border-zinc-700 px-4 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800"
        >
          再接続
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-6">
      <div className="flex items-center gap-3">
        <h1 className="text-lg font-semibold text-zinc-100">Docker</h1>
        {version && (
          <span className="rounded-full border border-zinc-700 px-2.5 py-0.5 text-xs text-zinc-400">
            {version}
          </span>
        )}
        <button
          onClick={refresh}
          className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
        >
          更新
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-900/60 bg-red-950/40 px-4 py-2.5 text-sm text-red-300">
          {error}
        </div>
      )}

      <ul className="space-y-1.5">
        {containers.length === 0 && (
          <li className="text-sm text-zinc-600">コンテナがありません</li>
        )}
        {containers.map((container) => {
          const running = container.state === "running";
          return (
            <li
              key={container.id}
              className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 px-4 py-2.5"
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  running ? "bg-emerald-500" : "bg-zinc-600"
                }`}
                title={container.state}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="truncate text-sm font-medium text-zinc-100">
                    {container.name}
                  </span>
                  <span className="truncate font-mono text-xs text-zinc-500">
                    {container.image}
                  </span>
                </div>
                <div className="text-xs text-zinc-500">
                  {container.status}
                  {container.ports.length > 0 && ` · ポート: ${container.ports.join(", ")}`}
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {running ? (
                  <>
                    <ActionButton
                      onClick={() => act("stop", container)}
                      confirming={confirmAction === `stop:${container.id}`}
                      disabled={busyId === container.id}
                    >
                      停止
                    </ActionButton>
                    <ActionButton
                      onClick={() => act("restart", container)}
                      confirming={confirmAction === `restart:${container.id}`}
                      disabled={busyId === container.id}
                    >
                      再起動
                    </ActionButton>
                  </>
                ) : (
                  <ActionButton
                    onClick={() => act("start", container)}
                    confirming={false}
                    disabled={busyId === container.id}
                  >
                    起動
                  </ActionButton>
                )}
                <ActionButton onClick={() => openLogs(container)} confirming={false} disabled={false}>
                  ログ
                </ActionButton>
              </div>
            </li>
          );
        })}
      </ul>

      <button
        onClick={() => setShowImages(!showImages)}
        className="w-fit text-xs text-zinc-500 hover:text-zinc-300"
      >
        イメージ ({images.length}) {showImages ? "▲" : "▼"}
      </button>
      {showImages && (
        <ul className="space-y-1">
          {images.map((img) => (
            <li
              key={img.id}
              className="flex items-baseline gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5"
            >
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-zinc-300">
                {img.tags.length > 0 ? img.tags.join(", ") : img.id}
              </span>
              <span className="shrink-0 text-xs text-zinc-500">{formatBytes(img.size)}</span>
              <span className="shrink-0 text-xs text-zinc-600">{formatRelative(img.created)}</span>
            </li>
          ))}
        </ul>
      )}

      {logTarget && (
        <div className="fixed inset-8 z-10 flex flex-col rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl">
          <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-2.5">
            <span className="text-sm font-medium text-zinc-100">
              ログ: {logTarget.name}(直近200行)
            </span>
            <button
              onClick={() => fetchLogs(logTarget.id)}
              className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:bg-zinc-800"
            >
              更新
            </button>
            <button
              onClick={toggleFollow}
              className={`rounded border px-2 py-0.5 text-xs ${
                follow
                  ? "border-emerald-700 bg-emerald-950/50 text-emerald-300"
                  : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"
              }`}
            >
              {follow ? "追従中(2秒ごと)" : "追従"}
            </button>
            <button
              onClick={closeLogs}
              className="ml-auto rounded px-2 py-0.5 text-sm text-zinc-400 hover:bg-zinc-800"
            >
              ✕ 閉じる
            </button>
          </div>
          <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed text-zinc-300">
            {logs}
          </pre>
        </div>
      )}
    </div>
  );
}

function ActionButton({
  onClick,
  confirming,
  disabled,
  children,
}: {
  onClick: () => void;
  confirming: boolean;
  disabled: boolean;
  children: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md border px-2.5 py-1 text-xs disabled:opacity-40 ${
        confirming
          ? "border-red-700 bg-red-950/60 text-red-300"
          : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"
      }`}
    >
      {confirming ? `本当に${children}?` : children}
    </button>
  );
}
