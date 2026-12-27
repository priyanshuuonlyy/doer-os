import type { ReactNode } from 'react';

export function WidgetHost({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <article className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4">
      <h3 className="text-sm font-medium text-white">{title}</h3>
      <div className="mt-3 text-sm text-slate-300">{children}</div>
    </article>
  );
}
