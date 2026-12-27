const dockApps = ['Instagram', 'WhatsApp', 'Music', 'Files', 'AI tools'];

export function FloatingDock() {
  return (
    <aside className="sticky top-5 flex h-fit flex-col gap-3 rounded-[2rem] border border-white/10 bg-slate-950/55 p-3 shadow-glass backdrop-blur-2xl">
      {dockApps.map((app) => (
        <button
          className="group rounded-[1.25rem] border border-white/10 bg-white/5 px-3 py-4 text-left transition hover:-translate-y-0.5 hover:bg-white/10"
          key={app}
          type="button"
        >
          <span className="block text-sm font-medium text-white">{app}</span>
          <span className="mt-1 hidden text-xs text-slate-300 group-hover:block">
            Expand inside dashboard
          </span>
        </button>
      ))}
    </aside>
  );
}
