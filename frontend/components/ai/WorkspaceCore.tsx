import { AssistantInput } from './AssistantInput';
import { ResultsStream } from './ResultsStream';

export function WorkspaceCore() {
  return (
    <section className="rounded-[2rem] border border-white/10 bg-slate-950/45 p-6 shadow-glass backdrop-blur-2xl">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,0.92fr)_360px]">
        <div className="space-y-4">
          <div>
            <p className="text-xs uppercase tracking-[0.32em] text-cyan">AI workspace</p>
            <h2 className="mt-3 text-4xl font-semibold leading-tight text-white">
              Talk to the dashboard and let it reshape the internet around you.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
              Text, voice, panel expansion, and AI execution all happen inside
              one immersive canvas.
            </p>
          </div>

          <AssistantInput />
        </div>

        <div className="space-y-3">
          <div className="rounded-[1.75rem] border border-white/10 bg-white/5 p-4">
            <p className="text-xs uppercase tracking-[0.28em] text-teal">Execution rail</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-300">
              <li>Open service panel</li>
              <li>Summarize unread activity</li>
              <li>Promote matching event widget</li>
              <li>Suggest follow-up actions</li>
            </ul>
          </div>

          <ResultsStream />
        </div>
      </div>
    </section>
  );
}
