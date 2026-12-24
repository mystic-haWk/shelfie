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
  readerOverlayOpen: boolean;
  readerTurnSeq: number;
  readerIsRtl: boolean;
  appIsDark: boolean;

  setActiveNav: (tab: AppNavTab) => void;
  openBook: (bookId: string) => void;
  closeBook: () => void;
  setStorageWarning: (msg: string | null) => void;
  setImportStatus: (status: ImportStatus | null) => void;
  pushToast: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
  bumpLibraryVersion: () => void;
  setReaderOverlayOpen: (open: boolean) => void;
  notifyReaderTurn: () => void;
  setReaderIsRtl: (rtl: boolean) => void;
  setAppIsDark: (dark: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeNav: 'library',
  activeBookId: null,
  storageWarning: null,
  importStatus: null,
  toasts: [],
  libraryVersion: 0,
  readerOverlayOpen: false,
  readerTurnSeq: 0,
  readerIsRtl: false,
  appIsDark:
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false,

  setActiveNav: (activeNav) => set({ activeNav }),
  openBook: (activeBookId) => set({ activeBookId, readerIsRtl: false }),
  closeBook: () => set({ activeBookId: null, readerOverlayOpen: false, readerIsRtl: false }),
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
  setReaderOverlayOpen: (readerOverlayOpen) => set({ readerOverlayOpen }),
  notifyReaderTurn: () =>
    set((state) => ({ readerTurnSeq: state.readerTurnSeq + 1 })),
  setReaderIsRtl: (readerIsRtl) => set({ readerIsRtl }),
  setAppIsDark: (appIsDark) => set({ appIsDark }),
}));
