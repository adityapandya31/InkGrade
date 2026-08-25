import axios from "axios";

const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

// Storing the JWT in localStorage (rather than an httpOnly cookie) is a
// deliberate trade-off: POST /auth/login returns the token in a JSON
// body, not a Set-Cookie header, so the frontend has to hold onto it
// itself -- there's no cookie for the browser to manage automatically.
// localStorage is readable by any JS running on the page, which is a
// real exposure if this app were ever vulnerable to XSS. An httpOnly
// cookie set by the server would close that gap, but would require
// changing how /auth/login responds, which was out of scope here.
export const TOKEN_STORAGE_KEY = "inkgrade_token";
// UI-only hint (see AuthContext.tsx) -- never used for real authorization.
export const ROLE_STORAGE_KEY = "inkgrade_role_hint";

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(ROLE_STORAGE_KEY);
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

/**
 * Converts a server-local file path (e.g. "./uploads/1/abc123.jpg", as
 * returned in crop_image_path) into a URL the browser can actually
 * fetch, via the backend's /files static mount. Depends on the known
 * upload path convention (UPLOAD_DIR/{exam_id}/{filename}) containing
 * the literal string "uploads/" -- if that convention ever changes on
 * the backend, this needs to change too.
 */
export function resolveImageUrl(cropImagePath: string | null): string | null {
  if (!cropImagePath) return null;
  const marker = "uploads/";
  const idx = cropImagePath.indexOf(marker);
  const relative = idx >= 0 ? cropImagePath.slice(idx + marker.length) : cropImagePath;
  return `${API_BASE_URL}/files/${relative}`;
}

/** Turns any error from an API call into a short, user-facing message. */
export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = (error.response?.data as { detail?: unknown } | undefined)?.detail;
    if (typeof detail === "string") return detail;
    if (error.response?.status === 401) return "Your session expired -- please log in again.";
    if (error.response?.status === 403) return "You don't have permission to do that.";
    if (error.response?.status === 404) return "Not found.";
    if (!error.response) return "Couldn't reach the server. Is the backend running?";
  }
  return "Something went wrong. Please try again.";
}
