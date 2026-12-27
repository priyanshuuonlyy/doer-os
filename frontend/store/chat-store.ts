import { create } from 'zustand';

export interface ChatAction {
  tool: string;
  message?: string;
  status: 'pending' | 'success' | 'failed';
}

interface ChatStore {
  input: string;
  thought: string;
  actions: ChatAction[];
  answer: string;
  reflection: string;
  isStreaming: boolean;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  setInput: (value: string) => void;
  startStreaming: () => void;
  updateThought: (value: string) => void;
  setActions: (actions: ChatAction[]) => void;
  updateAnswer: (chunk: string) => void;
  setReflection: (value: string) => void;
  endStreaming: (finalAnswer: string) => void;
  reset: () => void;
}

export const useChatStore = create<ChatStore>((set) => ({
  input: '',
  thought: '',
  actions: [],
  answer: '',
  reflection: '',
  isStreaming: false,
  history: [],
  setInput: (value) => set({ input: value }),
  startStreaming: () => set({
    thought: '',
    actions: [],
    answer: '',
    reflection: '',
    isStreaming: true
  }),
  updateThought: (value) => set({ thought: value }),
  setActions: (actions) => set({ actions }),
  updateAnswer: (chunk) => set((state) => ({ answer: state.answer + chunk })),
  setReflection: (value) => set({ reflection: value }),
  endStreaming: (finalAnswer) => set((state) => ({
    isStreaming: false,
    history: [
      ...state.history,
      { role: 'user', content: state.input },
      { role: 'assistant', content: finalAnswer }
    ],
    input: ''
  })),
  reset: () => set({
    input: '',
    thought: '',
    actions: [],
    answer: '',
    reflection: '',
    isStreaming: false
  })
}));
