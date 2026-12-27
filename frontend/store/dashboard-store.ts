import { create } from 'zustand';

interface DashboardStore {
  activePanelId: string | null;
  activeVoiceMode: boolean;
  setActivePanelId: (panelId: string | null) => void;
  setActiveVoiceMode: (value: boolean) => void;
}

export const useDashboardStore = create<DashboardStore>((set) => ({
  activePanelId: null,
  activeVoiceMode: false,
  setActivePanelId: (panelId) => set({ activePanelId: panelId }),
  setActiveVoiceMode: (value) => set({ activeVoiceMode: value }),
}));
