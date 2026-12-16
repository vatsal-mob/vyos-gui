import { confirmationKey } from "./useConfirmation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { usePendingStore } from "../store/pending";
import api from "../api/client";

interface Review {
  revision: string;
  timed_commit: boolean;
  changes: { kind: string; path: string; before: string[]; after: string[] }[];
}

export function message(error: unknown) {
  const detail = isAxiosError(error) && error.response?.data?.detail;
  return typeof detail === "string"
    ? detail
    : "Request failed. Verify the running configuration before retrying.";
}

export function usePendingChanges(open: boolean) {
  const store = usePendingStore();
  const { tokens } = store;
  const qc = useQueryClient();
  const preview = useQuery({
    queryKey: ["review", tokens],
    queryFn: async () =>
      (await api.post<Review>("/vyos/configure/review", { tokens })).data,
    enabled: open && tokens.length > 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  const commit = useMutation({
    mutationFn: async (note: string) => {
      const response = await api.post("/vyos/configure", {
        tokens,
        note,
        revision: preview.data?.revision,
      });
      if (["awaiting_confirmation", "unknown"].includes(response.data.state)) {
        store.track(response.data.snapshot, tokens);
        qc.setQueryData(confirmationKey, response.data);
        return { version: response.data.snapshot, tokens: [], timed: true };
      }
      if (response.data.state !== "saved") throw new Error();
      return { version: response.data.snapshot, tokens, timed: false };
    },
    retry: false,
    onSuccess: ({ tokens: applied }) => {
      applied.forEach(store.remove);
      qc.invalidateQueries();
    },
    onError: () => {
      qc.invalidateQueries({ queryKey: ["snapshots"] });
      qc.invalidateQueries({ queryKey: confirmationKey });
    },
  });
  return { ...store, preview, commit };
}
