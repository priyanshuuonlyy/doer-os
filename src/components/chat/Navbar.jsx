import { Bot, Settings, Volume2 } from 'lucide-react';

function Navbar({ agentSpec }) {
  const name = agentSpec?.agent_specification?.name ?? 'Doer';
  const version = agentSpec?.agent_specification?.version ?? '';
  const quickStatus =
    agentSpec?.behavioral_architecture?.response_patterns?.quick_status ??
    'Ready to help with concise responses.';
  const primaryTone = agentSpec?.core_personality?.tone?.primary ?? 'professional';

  return (
    <header className="glass-panel flex items-center justify-between rounded-3xl px-5 py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-teal/60 to-accent-blue/50 text-slate-900 shadow-glow">
          <Bot size={20} />
        </div>
        <div>
          <p className="text-sm uppercase tracking-[0.22em] text-slate-400">
            {name} {version ? `· v${version}` : ''}
          </p>
          <h1 className="text-lg font-semibold text-slate-50">
            {quickStatus}
          </h1>
          <p className="text-xs text-slate-400">Tone: {primaryTone.replace('_', ' ')}</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          className="rounded-2xl border border-surface-stroke bg-surface-soft px-3 py-2 text-sm text-slate-200 transition hover:border-surface-hover"
          type="button"
        >
          <Volume2 size={18} />
        </button>
        <button
          className="rounded-2xl border border-surface-stroke bg-surface-soft px-3 py-2 text-sm text-slate-200 transition hover:border-surface-hover"
          type="button"
        >
          <Settings size={18} />
        </button>
      </div>
    </header>
  );
}

export default Navbar;
