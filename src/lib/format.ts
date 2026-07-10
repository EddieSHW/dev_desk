export function formatDateTime(epoch: number): string {
  if (!epoch) return "-";
  return new Date(epoch * 1000).toLocaleString();
}

export function formatRelative(epoch: number): string {
  if (!epoch) return "-";
  const diff = Math.floor(Date.now() / 1000) - epoch;
  if (diff < 60) return "たった今";
  if (diff < 3600) return `${Math.floor(diff / 60)} 分前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 時間前`;
  if (diff < 86400 * 30) return `${Math.floor(diff / 86400)} 日前`;
  return new Date(epoch * 1000).toLocaleDateString();
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
