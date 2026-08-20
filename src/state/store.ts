import { create } from "zustand";
import type { AppSettings, TrackedAnime } from "@/types";
import { DEFAULT_SETTINGS } from "@/types";

interface AppState {
  settings: AppSettings;
  setSettings: (settings: AppSettings) => void;
  trackedList: TrackedAnime[];
  setTrackedList: (list: TrackedAnime[]) => void;
  unreadCount: number;
  setUnreadCount: (n: number) => void;
  isMonitoring: boolean;
  setIsMonitoring: (v: boolean) => void;
  lastCheckError: string | null;
  setLastCheckError: (v: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  settings: DEFAULT_SETTINGS,
  setSettings: (settings) => set({ settings }),
  trackedList: [],
  setTrackedList: (trackedList) => set({ trackedList }),
  unreadCount: 0,
  setUnreadCount: (unreadCount) => set({ unreadCount }),
  isMonitoring: false,
  setIsMonitoring: (isMonitoring) => set({ isMonitoring }),
  lastCheckError: null,
  setLastCheckError: (lastCheckError) => set({ lastCheckError }),
}));
