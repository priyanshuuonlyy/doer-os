import { MessageSquarePlus, Search } from 'lucide-react';
import { useMemo } from 'react';

function Sidebar({ chats, activeChatId, onNewChat, onSelectChat, onSearch, query }) {
  const filtered = useMemo(
    () =>
      chats.filter((chat) =>
        chat.title.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    [chats, query],
  );

  return (
    <aside className="glass-panel relative flex h-full w-72 flex-col rounded-3xl p-4">
      <div className="flex items-center gap-3">
        <button
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-accent-teal/60 to-accent-blue/40 px-4 py-2 text-sm font-semibold text-slate-900 transition hover:brightness-110"
          onClick={onNewChat}
          type="button"
        >
          <MessageSquarePlus size={16} />
          New chat
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-surface-soft px-3 py-2">
        <Search className="text-slate-400" size={16} />
        <input
          className="w-full bg-transparent text-sm text-slate-200 placeholder:text-slate-500 outline-none"
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Search chats"
          value={query}
        />
      </div>

      <div className="scrollbar mt-4 space-y-2 overflow-y-auto pr-1">
        {filtered.map((chat) => (
          <button
            className={`w-full rounded-2xl border px-4 py-3 text-left transition ${
              activeChatId === chat.id
                ? 'border-accent-blue/60 bg-surface-hover shadow-glow'
                : 'border-surface-stroke bg-surface-soft hover:border-surface-hover'
            }`}
            key={chat.id}
            onClick={() => onSelectChat(chat.id)}
            type="button"
          >
            <p className="text-sm font-semibold text-slate-100">{chat.title}</p>
            <p className="mt-1 truncate text-xs text-slate-500">{chat.preview}</p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.18em] text-slate-500">
              {chat.updated}
            </p>
          </button>
        ))}

        {!filtered.length && (
          <p className="rounded-2xl border border-dashed border-surface-stroke bg-surface-soft px-3 py-3 text-sm text-slate-500">
            No chats found. Try a different keyword.
          </p>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
