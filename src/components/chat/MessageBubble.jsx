import { Copy, RefreshCw } from 'lucide-react';
import { useState } from 'react';

function MessageBubble({ message, onCopy, onRegenerate }) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    onCopy?.(message.text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`group relative max-w-3xl rounded-2xl px-4 py-3 shadow-glow transition-all ${
          isUser
            ? 'bg-gradient-to-br from-accent-blue/30 to-accent-teal/20 text-slate-50'
            : 'bg-surface-soft text-slate-100'
        }`}
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
              isUser ? 'bg-white/15 text-slate-50' : 'bg-white/10 text-accent-amber'
            }`}
          >
            {isUser ? 'You' : 'AI'}
          </span>
          <div className="space-y-2">
            <p className="leading-relaxed text-slate-100/90">{message.text}</p>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span>{message.timestamp}</span>
              {!isUser && (
                <>
                  <button
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-slate-300 transition hover:bg-surface-hover"
                    onClick={handleCopy}
                    type="button"
                  >
                    <Copy size={14} />
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-slate-300 transition hover:bg-surface-hover"
                    onClick={() => onRegenerate?.(message)}
                    type="button"
                  >
                    <RefreshCw size={14} />
                    Regenerate
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MessageBubble;
