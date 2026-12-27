import { useEffect, useRef } from 'react';

import MessageBubble from './MessageBubble.jsx';

function TypingIndicator() {
  return (
    <div className="flex justify-start">
      <div className="flex items-center gap-2 rounded-2xl bg-surface-soft px-4 py-3 text-slate-300 shadow-panel">
        <span className="h-2 w-2 animate-typing rounded-full bg-accent-teal" />
        <span className="h-2 w-2 animate-typing rounded-full bg-accent-teal" style={{ animationDelay: '0.15s' }} />
        <span className="h-2 w-2 animate-typing rounded-full bg-accent-teal" style={{ animationDelay: '0.3s' }} />
        <span className="text-xs text-slate-400">Doer is thinking…</span>
      </div>
    </div>
  );
}

function ShimmerBubble() {
  return (
    <div className="flex justify-start">
      <div className="relative max-w-xl rounded-2xl bg-surface-soft px-4 py-4 shadow-panel">
        <div className="shimmer h-3 w-48 rounded-full bg-gradient-to-r from-surface-hover via-surface-soft to-surface-hover animate-shimmer" />
        <div className="shimmer mt-3 h-3 w-64 rounded-full bg-gradient-to-r from-surface-hover via-surface-soft to-surface-hover animate-shimmer" />
      </div>
    </div>
  );
}

function ChatWindow({ messages, isTyping, onCopy, onRegenerate }) {
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  return (
    <div className="glass-panel relative flex h-full flex-col rounded-3xl p-5">
      <div className="scrollbar flex-1 space-y-4 overflow-y-auto pr-2">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            onCopy={onCopy}
            onRegenerate={onRegenerate}
          />
        ))}
        {isTyping ? (
          <>
            <ShimmerBubble />
            <TypingIndicator />
          </>
        ) : null}
        <span ref={endRef} />
      </div>
    </div>
  );
}

export default ChatWindow;
