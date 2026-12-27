import { Mic, Paperclip, Send } from 'lucide-react';
import { useState } from 'react';

function InputBox({ onSend }) {
  const [value, setValue] = useState('');

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!value.trim()) return;
    onSend(value.trim());
    setValue('');
  };

  return (
    <form
      className="glass-panel flex items-end gap-3 rounded-3xl p-4"
      onSubmit={handleSubmit}
    >
      <button
        className="rounded-2xl border border-surface-stroke bg-surface-soft p-3 text-slate-300 transition hover:border-surface-hover"
        type="button"
      >
        <Paperclip size={18} />
      </button>
      <textarea
        className="min-h-[60px] flex-1 resize-none rounded-2xl border border-surface-stroke bg-surface-soft px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-accent-blue/70"
        onChange={(event) => setValue(event.target.value)}
        placeholder="Ask anything…"
        value={value}
      />
      <div className="flex flex-col gap-2">
        <button
          className="rounded-2xl border border-surface-stroke bg-surface-soft p-3 text-slate-300 transition hover:border-surface-hover"
          type="button"
        >
          <Mic size={18} />
        </button>
        <button
          className="inline-flex items-center justify-center rounded-2xl bg-gradient-to-r from-accent-teal/80 to-accent-blue/80 px-3 py-3 text-slate-900 shadow-glow transition hover:brightness-110 disabled:opacity-40"
          disabled={!value.trim()}
          type="submit"
        >
          <Send size={18} />
        </button>
      </div>
    </form>
  );
}

export default InputBox;
