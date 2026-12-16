import { create } from "zustand";

interface PendingState {
  tokens: string[];
  awaiting?: { id: number; tokens: string[] };
  track: (id: number, tokens: string[]) => void;
  resolve: (id: number, saved: boolean) => void;
  add: (tokens: string[]) => void;
  remove: (token: string) => void;
  clear: () => void;
}

export const usePendingStore = create<PendingState>((set) => ({
  tokens: [],
  add: (tokens) => set((state) => ({ tokens: [...state.tokens, ...tokens] })),
  remove: (token) =>
    set((state) => ({ tokens: state.tokens.filter((t) => t !== token) })),
  track: (id, tokens) => set({ awaiting: { id, tokens } }),
  resolve: (id, saved) =>
    set(({ awaiting, tokens }) => {
      if (awaiting?.id !== id) return {};
      return {
        awaiting: undefined,
        tokens: saved
          ? tokens.filter((t) => !awaiting.tokens.includes(t))
          : tokens,
      };
    }),
  clear: () => set({ tokens: [], awaiting: undefined }),
}));
