const ACCESS_KEY = 'unitrade_access_token';
const REFRESH_KEY = 'unitrade_refresh_token';

// In unit tests (jsdom) or when explicitly enabled, run in local demo mode.
export const isDemoMode =
  import.meta.env.VITE_DEMO_MODE === 'true' || import.meta.env.MODE === 'test';

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  try {
    return {
      accessToken: localStorage.getItem(ACCESS_KEY),
      refreshToken: localStorage.getItem(REFRESH_KEY),
    };
  } catch {
    return { accessToken: null, refreshToken: null };
  }
}

export function setStoredTokens(accessToken: string, refreshToken?: string | null): void {
  localStorage.setItem(ACCESS_KEY, accessToken);
  if (refreshToken !== undefined) {
    if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
    else localStorage.removeItem(REFRESH_KEY);
  }
}

export function clearStoredTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}
