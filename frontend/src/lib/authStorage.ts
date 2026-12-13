// Access tokens are kept in memory only; refresh tokens live in HttpOnly cookies.
let inMemoryAccessToken: string | null = null;

// In unit tests (jsdom) or when explicitly enabled, run in local demo mode.
export const isDemoMode =
  import.meta.env.VITE_DEMO_MODE === 'true' || import.meta.env.MODE === 'test';

export function getStoredTokens(): { accessToken: string | null; refreshToken: string | null } {
  return {
    accessToken: inMemoryAccessToken,
    refreshToken: null,
  };
}

export function setStoredTokens(accessToken: string, _refreshToken?: string | null): void {
  inMemoryAccessToken = accessToken || null;
}

export function clearStoredTokens(): void {
  inMemoryAccessToken = null;
}
