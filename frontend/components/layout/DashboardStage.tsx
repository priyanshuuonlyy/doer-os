import type { ReactNode } from 'react';

export function DashboardStage({
  dock,
  news,
  widgets,
  workspace,
}: {
  dock: ReactNode;
  news: ReactNode;
  widgets: ReactNode;
  workspace: ReactNode;
}) {
  return (
    <section className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)_108px]">
      <div className="space-y-4">
        {news}
        {widgets}
      </div>
      {workspace}
      {dock}
    </section>
  );
}
