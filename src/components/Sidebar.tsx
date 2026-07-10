import { useAppStore } from "../stores/appStore";
import { VIEWS } from "../views";

export default function Sidebar() {
  const activeView = useAppStore((s) => s.activeView);
  const setActiveView = useAppStore((s) => s.setActiveView);

  return (
    <nav className="flex h-full w-52 shrink-0 flex-col border-r border-zinc-800 bg-zinc-900">
      <div className="flex items-center gap-2 px-4 py-4">
        <span className="text-lg">🛠️</span>
        <span className="text-sm font-semibold tracking-wide text-zinc-100">
          Dev Desk
        </span>
      </div>
      <ul className="flex-1 space-y-0.5 overflow-y-auto px-2">
        {VIEWS.map((view, i) => (
          <li key={view.id}>
            <button
              onClick={() => setActiveView(view.id)}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors ${
                activeView === view.id
                  ? "bg-zinc-700/60 text-zinc-50"
                  : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              }`}
            >
              <span className="text-base">{view.icon}</span>
              <span className="flex-1 truncate">{view.label}</span>
              <kbd className="text-[10px] text-zinc-600">
                ⌃{(i + 1) % 10}
              </kbd>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
