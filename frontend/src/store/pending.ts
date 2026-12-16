import { create } from "zustand";

interface PendingState {
  tokens: string[];
  add: (tokens: string[]) => void;
  remove: (token: string) => void;
  clear: () => void;
}

export const usePendingStore = create<PendingState>((set) => ({
  tokens: [],
  add: (tokens) => set((state) => ({ tokens: [...state.tokens, ...tokens] })),
  remove: (token) =>
    set((state) => ({ tokens: state.tokens.filter((t) => t !== token) })),
  clear: () => set({ tokens: [] }),
}));
