import { useEffect } from "react";
import Sidebar from "./components/Sidebar";
import { useAppStore } from "./stores/appStore";
import { VIEWS } from "./views";

export default function App() {
  const activeView = useAppStore((s) => s.activeView);
  const visitedViews = useAppStore((s) => s.visitedViews);
  const setActiveView = useAppStore((s) => s.setActiveView);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey || e.altKey || e.metaKey) return;
      // Ctrl+1〜9 が VIEWS の 1〜9 番目、Ctrl+0 が 10 番目
      const digit = Number.parseInt(e.key, 10);
      if (Number.isNaN(digit)) return;
      const index = digit === 0 ? 9 : digit - 1;
      const view = VIEWS[index];
      if (view) {
        e.preventDefault();
        setActiveView(view.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setActiveView]);

  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="relative min-w-0 flex-1">
        {VIEWS.filter((v) => visitedViews.includes(v.id)).map((view) => (
          <div
            key={view.id}
            className="absolute inset-0 overflow-hidden"
            style={{ display: view.id === activeView ? undefined : "none" }}
          >
            <view.component />
          </div>
        ))}
      </main>
    </div>
  );
}
