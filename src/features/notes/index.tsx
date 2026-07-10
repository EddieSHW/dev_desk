import { useEffect, useRef, useState } from "react";
import { ipc, type Note } from "../../lib/ipc";

export default function NotesView() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selected = notes.find((n) => n.id === selectedId) ?? null;

  useEffect(() => {
    ipc("notes_list")
      .then((list) => {
        setNotes(list);
        if (list.length > 0) setSelectedId(list[0].id);
      })
      .catch((e) => setError(String(e)));
  }, []);

  // 編集はローカル state に即反映し、保存は 500ms デバウンスで DB へ
  function edit(id: number, patch: Partial<Pick<Note, "title" | "body">>) {
    setNotes((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, ...patch } : n));
      const note = next.find((n) => n.id === id);
      if (note) scheduleSave(note);
      return next;
    });
  }

  function scheduleSave(note: Note) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      ipc("notes_update", {
        id: note.id,
        title: note.title,
        body: note.body,
      }).catch((e) => setError(String(e)));
    }, 500);
  }

  async function createNote() {
    try {
      const note = await ipc("notes_create", { title: "無題のノート" });
      setNotes((prev) => [note, ...prev]);
      setSelectedId(note.id);
    } catch (e) {
      setError(String(e));
    }
  }

  async function deleteNote(id: number) {
    try {
      await ipc("notes_delete", { id });
      setNotes((prev) => {
        const next = prev.filter((n) => n.id !== id);
        if (selectedId === id) setSelectedId(next[0]?.id ?? null);
        return next;
      });
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <div className="flex h-full">
      <div className="flex w-60 shrink-0 flex-col border-r border-zinc-800">
        <div className="flex items-center justify-between px-3 py-2">
          <h1 className="text-sm font-semibold text-zinc-100">ノート</h1>
          <button
            onClick={createNote}
            className="rounded-md border border-zinc-700 px-2 py-0.5 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            + 新規
          </button>
        </div>
        <ul className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          {notes.map((note) => (
            <li key={note.id} className="group relative">
              <button
                onClick={() => setSelectedId(note.id)}
                className={`w-full rounded-md px-2.5 py-2 text-left ${
                  note.id === selectedId ? "bg-zinc-800" : "hover:bg-zinc-800/50"
                }`}
              >
                <div className="truncate pr-5 text-sm text-zinc-200">
                  {note.title || "無題"}
                </div>
                <div className="text-[10px] text-zinc-500">
                  {new Date(note.updated_at * 1000).toLocaleString()}
                </div>
              </button>
              <button
                onClick={() => deleteNote(note.id)}
                title="削除"
                className="absolute right-1.5 top-1.5 hidden rounded px-1 text-xs text-zinc-500 hover:bg-zinc-700 hover:text-red-400 group-hover:block"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <div className="border-b border-red-900/60 bg-red-950/40 px-4 py-2 text-xs text-red-300">
            {error}
          </div>
        )}
        {selected ? (
          <>
            <input
              value={selected.title}
              onChange={(e) => edit(selected.id, { title: e.target.value })}
              placeholder="タイトル"
              className="shrink-0 border-b border-zinc-800 bg-transparent px-5 py-3 text-base font-medium text-zinc-100 outline-none placeholder:text-zinc-600"
            />
            <textarea
              value={selected.body}
              onChange={(e) => edit(selected.id, { body: e.target.value })}
              placeholder="ここにメモを書く…(自動保存されます)"
              spellCheck={false}
              className="min-h-0 flex-1 resize-none bg-transparent p-5 font-mono text-sm leading-relaxed text-zinc-200 outline-none placeholder:text-zinc-600"
            />
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-zinc-500">
            「+ 新規」でノートを作成してください
          </div>
        )}
      </div>
    </div>
  );
}
