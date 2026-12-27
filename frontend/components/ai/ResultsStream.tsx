'use client';

import { useChatStore } from '../../store/chat-store';
import { Brain, Terminal, MessageSquare, RefreshCw } from 'lucide-react';

export function ResultsStream() {
  const { thought, actions, answer, reflection, isStreaming } = useChatStore();

  const hasContent = thought || actions.length > 0 || answer || reflection;

  if (!hasContent) {
    return (
      <div className="rounded-[1.5rem] border border-white/10 bg-white/5 p-4 flex flex-col items-center justify-center py-10 text-center">
        <p className="text-xs uppercase tracking-[0.28em] text-cyan">AI results</p>
        <p className="mt-3 text-sm leading-6 text-slate-400 max-w-[280px]">
          Results stream in here as structured actions, summaries, widget
          changes, and suggested next steps.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 1. Thought Process */}
      {thought && (
        <div className="rounded-[1.25rem] border border-indigo-500/20 bg-indigo-950/20 p-4 shadow-glass">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-indigo-400">
            <Brain size={14} className={isStreaming && !answer ? "animate-pulse" : ""} />
            <span>Thought (Intent Parser & Planner)</span>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-300">
            {thought}
          </p>
        </div>
      )}

      {/* 2. Actions & Execution (Tool Router & Executor) */}
      {actions.length > 0 && (
        <div className="rounded-[1.25rem] border border-cyan-500/20 bg-cyan-950/20 p-4 shadow-glass">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-cyan">
            <Terminal size={14} />
            <span>Actions Executed (Tool Router & Executor)</span>
          </div>
          <ul className="mt-3 space-y-2 text-xs font-mono text-slate-300">
            {actions.map((act, index) => (
              <li key={index} className="flex items-start gap-2">
                <span className={`inline-block h-1.5 w-1.5 rounded-full mt-1.5 ${
                  act.status === 'success' ? 'bg-emerald-400' :
                  act.status === 'failed' ? 'bg-rose-400' : 'bg-amber-400 animate-ping'
                }`} />
                <span>{act.tool}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 3. Final Streaming Answer */}
      {answer && (
        <div className="rounded-[1.25rem] border border-white/10 bg-slate-900/40 p-4 shadow-glass">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-teal">
            <MessageSquare size={14} />
            <span>Doer response</span>
          </div>
          <div className="mt-3 text-sm leading-7 text-slate-200 whitespace-pre-wrap">
            {answer}
            {isStreaming && !reflection && (
              <span className="inline-block h-4 w-1 animate-pulse bg-teal ml-1" />
            )}
          </div>
        </div>
      )}

      {/* 4. Outcome Reflection & Memory Update */}
      {reflection && (
        <div className="rounded-[1.25rem] border border-emerald-500/20 bg-emerald-950/10 p-4 shadow-glass">
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-emerald-400">
            <RefreshCw size={14} className={isStreaming ? "animate-spin" : ""} style={{ animationDuration: '4s' }} />
            <span>Memory Update & Reflection (Outcome Engine)</span>
          </div>
          <p className="mt-2 text-xs italic leading-5 text-slate-400">
            {reflection}
          </p>
        </div>
      )}
    </div>
  );
}
