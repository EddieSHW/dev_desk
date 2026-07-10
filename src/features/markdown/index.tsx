import { useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { oneDark } from "@codemirror/theme-one-dark";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { open, save } from "@tauri-apps/plugin-dialog";
import { ipc } from "../../lib/ipc";

const MD_FILTER = [{ name: "Markdown", extensions: ["md", "markdown", "txt"] }];

export default function MarkdownView() {
  const [content, setContent] = useState("# Markdown プレビュー\n\n左に書くと右に反映されます。\n");
  const [path, setPath] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  async function openFile() {
    try {
      const selected = await open({ filters: MD_FILTER, multiple: false });
      if (typeof selected !== "string") return;
      setContent(await ipc("file_read_text", { path: selected }));
      setPath(selected);
      setStatus("");
    } catch (e) {
      setStatus(`開けませんでした: ${e}`);
    }
  }

  async function saveFile(forcePicker: boolean) {
    try {
      let target = path;
      if (forcePicker || !target) {
        const selected = await save({ filters: MD_FILTER });
        if (!selected) return;
        target = selected;
      }
      await ipc("file_write_text", { path: target, content });
      setPath(target);
      setStatus(`保存しました: ${target}`);
    } catch (e) {
      setStatus(`保存できませんでした: ${e}`);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800 px-4 py-2">
        <h1 className="mr-2 text-sm font-semibold text-zinc-100">Markdown</h1>
        <ToolbarButton onClick={openFile}>開く</ToolbarButton>
        <ToolbarButton onClick={() => saveFile(false)}>保存</ToolbarButton>
        <ToolbarButton onClick={() => saveFile(true)}>名前を付けて保存</ToolbarButton>
        <span className="ml-2 truncate text-xs text-zinc-500">{status || path || "(未保存)"}</span>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-1/2 overflow-hidden border-r border-zinc-800">
          <CodeMirror
            value={content}
            onChange={setContent}
            extensions={[markdown()]}
            theme={oneDark}
            height="100%"
            style={{ height: "100%" }}
            basicSetup={{ lineNumbers: true, foldGutter: false }}
          />
        </div>
        <div className="prose prose-invert prose-sm w-1/2 max-w-none overflow-y-auto p-6">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      </div>
    </div>
  );
}

function ToolbarButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      onClick={onClick}
      className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
    >
      {children}
    </button>
  );
}
