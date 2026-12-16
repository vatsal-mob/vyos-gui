import { usePendingStore } from "../store/pending";
import axios from "axios";
import { useAuthStore } from "../store/auth";

const api = axios.create({
  baseURL: "/api",
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (config.method === "get") config.timeout ||= 45_000;
  return config;
});

export function apiError(error: unknown, fallback: string) {
  if (!axios.isAxiosError(error)) return fallback;
  const body = error.response?.data;
  const message = typeof body?.detail === "string" ? body.detail : fallback;
  const id = body?.request_id;
  return typeof id === "string" ? `${message} (Request ${id})` : message;
}

api.interceptors.response.use(
  (res) => {
    if (Array.isArray(res.data?.staged))
      usePendingStore.getState().add(res.data.staged);
    return res;
  },
  (error) => {
    if (error.response?.status === 401) {
      useAuthStore.getState().logout();
      window.location.href = "/login";
    }
    return Promise.reject(error);
  },
);

export default api;
