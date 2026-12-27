const widgets = [
  'Social pulse',
  'Notes',
  'Music control',
  'File stack',
  'Trend vector',
  'Task stream',
];

export function WidgetGrid() {
  return (
    <section className="rounded-[2rem] border border-white/10 bg-slate-950/45 p-5 shadow-glass backdrop-blur-2xl">
      <p className="text-xs uppercase tracking-[0.28em] text-cyan">Widget grid</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {widgets.map((widget) => (
          <article
            className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4 transition hover:-translate-y-0.5 hover:bg-white/10"
            key={widget}
          >
            <h3 className="text-sm font-medium text-white">{widget}</h3>
            <p className="mt-2 text-xs leading-6 text-slate-300">
              Modular widget shell that can expand into an interactive panel.
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
