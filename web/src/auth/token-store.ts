const STORAGE_KEY = 'supplychainiq.token';

let memoryToken: string | null = null;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/** JWT kept in memory and mirrored to sessionStorage (cleared when the tab closes). */
export const tokenStore = {
  get(): string | null {
    if (memoryToken) return memoryToken;
    memoryToken = storage()?.getItem(STORAGE_KEY) ?? null;
    return memoryToken;
  },
  set(token: string): void {
    memoryToken = token;
    storage()?.setItem(STORAGE_KEY, token);
  },
  clear(): void {
    memoryToken = null;
    storage()?.removeItem(STORAGE_KEY);
  },
};
