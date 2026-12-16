const TOKEN_KEY = "atlasimmo_token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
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
