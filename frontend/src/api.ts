import { demoFetch } from "./demoApi";

const TOKEN_KEY = "atlasimmo_token";

export const isStaticDemoMode: boolean =
  import.meta.env.VITE_GITHUB_PAGES === "true" ||
  (typeof window !== "undefined" && window.location.hostname.endsWith("github.io"));

export function assetUrl(rawPath: string): string {
  if (!rawPath) return rawPath;
  if (rawPath.startsWith("http://") || rawPath.startsWith("https://") || rawPath.startsWith("data:")) {
    return rawPath;
  }
  const base = import.meta.env.BASE_URL || "/";
  const cleanBase = base.endsWith("/") ? base : `${base}/`;
  let cleanPath = rawPath;
  // Normalize against any already-applied base path so we never double-prefix
  while (cleanBase !== "/" && cleanPath.startsWith(cleanBase)) {
    cleanPath = cleanPath.slice(cleanBase.length);
  }
  cleanPath = cleanPath.startsWith("/") ? cleanPath.slice(1) : cleanPath;
  return `${cleanBase}${cleanPath}`;
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isStaticDemoMode) {
    return demoFetch<T>(path, options);
  }

  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const resp = await fetch(path, { ...options, headers });
  if (!resp.ok) {
    let message = `Erreur HTTP ${resp.status}`;
    try {
      const err = await resp.json();
      if (err.detail) message = typeof err.detail === "string" ? err.detail : JSON.stringify(err.detail);
    } catch {
      // ignore json error
    }
    throw new Error(message);
  }
  return resp.json() as Promise<T>;
}

export function formatMad(amount: number, txType?: string): string {
  const formatted = new Intl.NumberFormat("fr-MA", { maximumFractionDigits: 0 }).format(Math.round(amount));
  return txType === "location" ? `${formatted} MAD/mois` : `${formatted} MAD`;
}
