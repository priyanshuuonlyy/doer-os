const demoEvents = [
  {
    id: 'launch',
    category: 'Space',
    title: 'Rocket launch window opens',
    summary:
      'A high-interest orbital launch is trending globally, so the AI promoted a temporary event widget.',
  },
  {
    id: 'devices',
    category: 'AI',
    title: 'On-device assistants are heating up',
    summary:
      'Device-native AI is accelerating across consumer products and matches current behavior signals.',
  },
];

export function NewsPanel() {
  return (
    <aside className="rounded-[2rem] border border-white/10 bg-slate-950/45 p-5 shadow-glass backdrop-blur-2xl">
      <p className="text-xs uppercase tracking-[0.28em] text-cyan">Discovery</p>
      <h2 className="mt-3 text-xl font-semibold">News and trend mesh</h2>

      <div className="mt-4 space-y-3">
        {demoEvents.map((event) => (
          <article
            className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4"
            key={event.id}
          >
            <span className="text-xs uppercase tracking-[0.24em] text-teal">
              {event.category}
            </span>
            <h3 className="mt-2 text-lg font-medium text-white">{event.title}</h3>
            <p className="mt-2 text-sm leading-6 text-slate-300">{event.summary}</p>
          </article>
        ))}
      </div>
    </aside>
  );
}
