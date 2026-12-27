import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';

import { agentSpec } from './agentSpec.js';
import ChatWindow from './components/chat/ChatWindow.jsx';
import InputBox from './components/chat/InputBox.jsx';
import Navbar from './components/chat/Navbar.jsx';
import Sidebar from './components/chat/Sidebar.jsx';

function createTimestamp() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const starterMessages = [
  {
    id: 'm-1',
    role: 'assistant',
    text: 'Hi! I am Doer. Ask me anything or say “make a plan for tomorrow” to start.',
    timestamp: createTimestamp(),
  },
  {
    id: 'm-2',
    role: 'user',
    text: 'Give me three calm productivity tips in English (India).',
    timestamp: createTimestamp(),
  },
  {
    id: 'm-3',
    role: 'assistant',
    text: 'Sure. 1) Set one main goal for the morning. 2) Keep breaks short but frequent. 3) Close distracting tabs while you focus.',
    timestamp: createTimestamp(),
  },
];

function buildChat(id, title) {
  return {
    id,
    title,
    preview: 'Ask anything, keep it clean and fast.',
    updated: 'Just now',
    messages: starterMessages,
  };
}

function ChatApp() {
  const [chats, setChats] = useState([buildChat('chat-1', 'Today')]);
  const [activeChatId, setActiveChatId] = useState('chat-1');
  const [search, setSearch] = useState('');
  const [isTyping, setIsTyping] = useState(false);

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === activeChatId) ?? chats[0],
    [activeChatId, chats],
  );

  const pushMessage = (role, text) => {
    setChats((current) =>
      current.map((chat) =>
        chat.id === activeChat.id
          ? {
              ...chat,
              updated: 'Just now',
              messages: [
                ...chat.messages,
                { id: `${chat.id}-${chat.messages.length + 1}`, role, text, timestamp: createTimestamp() },
              ],
            }
          : chat,
      ),
    );
  };

  const handleSend = (text) => {
    if (!text.trim()) return;
    pushMessage('user', text.trim());
    setIsTyping(true);

    const reply =
      'Here is a crisp answer: • Focus on one task at a time. • Write short notes. • Keep context visible. If you need more, ask me to expand.';
    const tokens = reply.split(' ');
    let buffer = '';
    let index = 0;

    const stream = () => {
      buffer += `${tokens[index]} `;
      index += 1;

      if (index < tokens.length) {
        requestAnimationFrame(stream);
      } else {
        pushMessage('assistant', buffer.trim());
        setIsTyping(false);
      }
    };

    requestAnimationFrame(stream);
  };

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      console.error('Copy failed', error);
    }
  };

  const handleRegenerate = (message) => {
    if (!message) return;
    setIsTyping(true);
    setTimeout(() => {
      pushMessage(
        'assistant',
        'Another take: keep it simple, keep it short, and ask me to dive deeper when you want more detail.',
      );
      setIsTyping(false);
    }, 900);
  };

  const handleNewChat = () => {
    const id = `chat-${chats.length + 1}`;
    setChats((current) => [buildChat(id, `Conversation ${current.length + 1}`), ...current]);
    setActiveChatId(id);
  };

  return (
    <div className="min-h-screen bg-surface px-5 py-5 lg:px-10">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <Navbar agentSpec={agentSpec} />

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_1fr]">
          <Sidebar
            activeChatId={activeChat.id}
            chats={chats}
            onNewChat={handleNewChat}
            onSearch={setSearch}
            onSelectChat={setActiveChatId}
            query={search}
          />

          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-2xl border border-surface-stroke bg-surface-soft px-4 py-3 text-sm text-slate-300">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-accent-teal/20 text-accent-teal">
                  <Plus size={16} />
                </span>
                <p>Start with a short question in English (India) or Hinglish. Doer keeps responses crisp.</p>
              </div>
              <span className="rounded-full border border-surface-stroke px-3 py-1 text-xs text-slate-400">
                Live
              </span>
            </div>

            <div className="grid h-[70vh] grid-rows-[1fr_auto] gap-4 lg:h-[72vh]">
              <ChatWindow
                isTyping={isTyping}
                messages={activeChat.messages}
                onCopy={handleCopy}
                onRegenerate={handleRegenerate}
              />
              <InputBox onSend={handleSend} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChatApp;
