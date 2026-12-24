import { create } from 'zustand';
import type { AppNavTab } from '../types';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'error' | 'success';
}

export interface ImportStatus {
  active: boolean;
  current: number;
  total: number;
  fileName: string;
}

interface UiState {
  activeNav: AppNavTab;
  activeBookId: string | null;
  storageWarning: string | null;
  importStatus: ImportStatus | null;
  toasts: ToastMessage[];
  libraryVersion: number;

  setActiveNav: (tab: AppNavTab) => void;
  openBook: (bookId: string) => void;
  closeBook: () => void;
  setStorageWarning: (msg: string | null) => void;
  setImportStatus: (status: ImportStatus | null) => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  bumpLibraryVersion: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeNav: 'library',
  activeBookId: null,
  storageWarning: null,
  importStatus: null,
  toasts: [],
  libraryVersion: 0,

  setActiveNav: (activeNav) => set({ activeNav }),
  openBook: (activeBookId) => set({ activeBookId }),
  closeBook: () => set({ activeBookId: null }),
  setStorageWarning: (storageWarning) => set({ storageWarning }),
  setImportStatus: (importStatus) => set({ importStatus }),
  pushToast: (text, tone = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-2), { id, text, tone }],
    }));
    window.setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, tone === 'error' ? 5200 : 3200);
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),
  bumpLibraryVersion: () =>
    set((state) => ({ libraryVersion: state.libraryVersion + 1 })),
}));
