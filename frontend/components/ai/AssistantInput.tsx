'use client';

import React, { useRef, useEffect } from 'react';
import { useChatStore } from '../../store/chat-store';
import { Send, Sparkles, Command } from 'lucide-react';

export function AssistantInput() {
  const {
    input,
    setInput,
    isStreaming,
    startStreaming,
    updateThought,
    setActions,
    updateAnswer,
    setReflection,
    endStreaming,
  } = useChatStore();

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [input]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!input.trim() || isStreaming) return;

    const userMessage = input.trim();
    startStreaming();

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, userId: 'default_user' }),
      });

      if (!response.ok) {
        throw new Error(`API returned error: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('ReadableStream not supported by response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let done = false;
      let buffer = '';

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        if (value) {
          const chunk = decoder.decode(value);
          buffer += chunk;

          // Parse buffer based on section headers
          const thoughtIdx = buffer.indexOf('[THOUGHT]');
          const actionIdx = buffer.indexOf('[ACTION]');
          const answerIdx = buffer.indexOf('[ANSWER]');
          const reflectionIdx = buffer.indexOf('[REFLECTION]');

          // 1. Extract thought
          if (thoughtIdx !== -1) {
            const end = actionIdx !== -1 ? actionIdx : (answerIdx !== -1 ? answerIdx : (reflectionIdx !== -1 ? reflectionIdx : buffer.length));
            const thoughtText = buffer.substring(thoughtIdx + '[THOUGHT]'.length, end).trim();
            updateThought(thoughtText);
          }

          // 2. Extract actions
          if (actionIdx !== -1) {
            const end = answerIdx !== -1 ? answerIdx : (reflectionIdx !== -1 ? reflectionIdx : buffer.length);
            const actionsStr = buffer.substring(actionIdx + '[ACTION]'.length, end).trim();
            const lines = actionsStr.split('\n').filter(l => l.trim().startsWith('-'));
            const parsedActions = lines.map(line => {
              const cleaned = line.replace(/^-\s*/, '').trim();
              if (cleaned.toLowerCase().includes('success') || cleaned.toLowerCase().includes('executed')) {
                return { tool: cleaned, status: 'success' as const };
              } else if (cleaned.toLowerCase().includes('failed') || cleaned.toLowerCase().includes('error')) {
                return { tool: cleaned, status: 'failed' as const };
              } else {
                return { tool: cleaned, status: 'pending' as const };
              }
            });
            setActions(parsedActions);
          }

          // 3. Extract answer
          if (answerIdx !== -1) {
            const end = reflectionIdx !== -1 ? reflectionIdx : buffer.length;
            const answerText = buffer.substring(answerIdx + '[ANSWER]'.length, end);
            // Replace full answer in store with the parsed answer text
            useChatStore.setState({ answer: answerText });
          }

          // 4. Extract reflection
          if (reflectionIdx !== -1) {
            const reflectionText = buffer.substring(reflectionIdx + '[REFLECTION]'.length).trim();
            setReflection(reflectionText);
          }
        }
      }

      // Finish streaming and update store history
      const finalState = useChatStore.getState();
      endStreaming(finalState.answer);

    } catch (err: any) {
      console.error('Error during streaming chat:', err);
      updateAnswer(`\nError: ${err.message || 'Failed to stream response.'}`);
      useChatStore.setState({ isStreaming: false });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const quickPrompts = [
    "Open Instagram and summarize my DMs",
    "Pin the news widget to the top row",
    "Open the media panel and play music",
    "Hide sidebar",
  ];

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="relative rounded-[1.5rem] border border-white/10 bg-slate-950/60 p-3 shadow-inner">
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Command the dashboard (e.g. 'Open media panel and play music')..."
          rows={1}
          disabled={isStreaming}
          className="w-full resize-none bg-transparent px-3 py-2 text-sm text-slate-200 outline-none placeholder:text-slate-500 focus:ring-0"
        />

        <div className="flex items-center justify-between border-t border-white/5 pt-2 mt-2 px-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Command size={12} />
            <span>Enter to execute</span>
          </div>

          <button
            type="submit"
            disabled={!input.trim() || isStreaming}
            className="flex items-center gap-1.5 rounded-xl bg-cyan px-3 py-1.5 text-xs font-medium text-slate-950 transition hover:bg-teal disabled:opacity-50 disabled:hover:bg-cyan"
          >
            {isStreaming ? (
              <>
                <Sparkles size={12} className="animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Send size={12} />
                <span>Execute</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Suggested Quick Commands */}
      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((prompt, i) => (
          <button
            key={i}
            onClick={() => setInput(prompt)}
            disabled={isStreaming}
            className="rounded-full border border-white/5 bg-white/5 px-3 py-1 text-xs text-slate-400 transition hover:border-white/10 hover:bg-white/10 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
