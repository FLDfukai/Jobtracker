import { create } from 'zustand';

interface AppState {
  appReady: boolean;
  setAppReady: (ready: boolean) => void;
}

export const useStore = create<AppState>((set) => ({
  appReady: true,
  setAppReady: (appReady) => set({ appReady }),
}));
