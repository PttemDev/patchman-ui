import { create } from 'zustand';

const CLASSIC_KEY = 'patchman.qa.classicSidebar';

function readClassic(): boolean {
  try { return localStorage.getItem(CLASSIC_KEY) === '1'; } catch { return false; }
}

// Whether the QA sidebar rail shows the classic in-sidebar dashboard or the
// hub's section list. Shared so the hub tab can drop its own section nav
// while the sidebar already shows the same list.
interface QASidebarState {
  classic: boolean;
  setClassic: (v: boolean) => void;
}

export const useQASidebarStore = create<QASidebarState>((set) => ({
  classic: readClassic(),
  setClassic: (v) => {
    set({ classic: v });
    try { localStorage.setItem(CLASSIC_KEY, v ? '1' : '0'); } catch { /* private mode */ }
  },
}));
