import axios from "axios";

/**
 * Centralized axios instance.
 *
 * In dev, Vite proxies /api → http://localhost:8000.
 * In production, set VITE_API_BASE_URL to the backend origin.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 120_000,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const detail =
      error.response?.data?.detail ?? error.message ?? "Unknown error";
    console.error(`[API ${error.response?.status ?? "ERR"}]`, detail);
    return Promise.reject(error);
  },
);

export default api;
