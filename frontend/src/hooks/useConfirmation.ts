import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import api from "../api/client";
import { usePendingStore } from "../store/pending";

export interface Confirmation {
  state: string;
  snapshot: number;
  remaining: number;
  margin: number;
  ready?: boolean;
  reason?: string;
}

export const confirmationKey = ["configuration-confirmation"];
export const finished = [
  "saved",
  "confirmed_unsaved",
  "rolled_back",
  "original_verified",
];

export function useConfirmation() {
  const qc = useQueryClient();
  const [now, setNow] = useState(Date.now);
  const query = useQuery({
    queryKey: confirmationKey,
    queryFn: async ({ signal }) => {
      const last = qc.getQueryData<Confirmation>(confirmationKey);
      return (
        await api.get<Confirmation>("/vyos/confirmation", {
          signal,
          params: last?.snapshot ? { version: last.snapshot } : {},
        })
      ).data;
    },
    retry: false,
    refetchInterval: ({ state }) => {
      const status = state.data?.state;
      if (status && finished.includes(status)) return false;
      return status && status !== "idle" ? 5000 : 30000;
    },
    gcTime: 0,
  });
  const info = query.data;
  const id = info?.snapshot;
  const state = info?.state;
  const terminal = !!state && finished.includes(state);
  useEffect(() => {
    if (!id) return;
    if (terminal) {
      usePendingStore
        .getState()
        .resolve(id, state === "saved" || state === "confirmed_unsaved");
      qc.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== confirmationKey[0],
      });
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [id, state, terminal, qc]);
  const decide = useMutation({
    mutationFn: async (action: "confirm" | "cancel") => {
      await qc.cancelQueries({ queryKey: confirmationKey });
      return (
        await api.post<Confirmation>(`/vyos/confirmation/${id}/${action}`)
      ).data;
    },
    retry: false,
    onSuccess: (data) => qc.setQueryData(confirmationKey, data),
    onError: () => qc.invalidateQueries({ queryKey: confirmationKey }),
  });
  const seconds = Math.max(
    0,
    (info?.remaining ?? 0) -
      Math.floor(Math.max(0, now - query.dataUpdatedAt) / 1000),
  );
  const dismiss = () => {
    decide.reset();
    qc.setQueryData(confirmationKey, { state: "idle" });
  };
  return { info, seconds, terminal, decide, dismiss, offline: query.isError };
}
