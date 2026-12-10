import { getEnv } from '@/platform/config/env';
import { getTwiggaConfig } from './config';

interface TokenCache {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
}

let cache: TokenCache | null = null;

/**
 * Bearer access token for Twigga Document DB / Storage / Hosting calls.
 * Prefer TWIGGA_ACCESS_TOKEN; else sign in with TWIGGA_SERVICE_EMAIL/PASSWORD.
 */
export async function getTwiggaAccessToken(): Promise<string> {
  const env = getEnv();
  if (env.TWIGGA_ACCESS_TOKEN) {
    return env.TWIGGA_ACCESS_TOKEN;
  }

  const now = Date.now();
  if (cache && cache.expiresAtMs > now + 60_000) {
    return cache.accessToken;
  }

  if (cache?.refreshToken) {
    try {
      cache = await refreshAccessToken(cache.refreshToken);
      return cache.accessToken;
    } catch {
      cache = null;
    }
  }

  const email = env.TWIGGA_SERVICE_EMAIL;
  const password = env.TWIGGA_SERVICE_PASSWORD;
  if (!email || !password) {
    throw new Error(
      'Twigga auth requires TWIGGA_ACCESS_TOKEN or TWIGGA_SERVICE_EMAIL + TWIGGA_SERVICE_PASSWORD',
    );
  }

  cache = await signIn(email, password);
  return cache.accessToken;
}

/** Test helper. */
export function resetTwiggaTokenCache(): void {
  cache = null;
}

function tokenCache(body: {
  accessToken?: string;
  refreshToken?: string;
  expiresIn?: number;
}): TokenCache {
  if (!body.accessToken) {
    throw new Error('Twigga sign-in response missing accessToken');
  }
  return {
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    expiresAtMs: Date.now() + (body.expiresIn ?? 3600) * 1000,
  };
}

async function exchangeAuthCode(code: string): Promise<TokenCache> {
  const cfg = getTwiggaConfig();
  if (!cfg.appSecret) {
    throw new Error(
      'Twigga sign-in requires TWIGGA_APP_SECRET to exchange the authorization code',
    );
  }
  const res = await fetch(`${cfg.endpoints.auth}/auth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      appId: cfg.appId,
      appSecret: cfg.appSecret,
    }),
  });
  if (!res.ok) {
    throw new Error(`Twigga code exchange failed: HTTP ${res.status}`);
  }
  return tokenCache(
    (await res.json()) as {
      accessToken?: string;
      refreshToken?: string;
      expiresIn?: number;
    },
  );
}

async function signIn(email: string, password: string): Promise<TokenCache> {
  const cfg = getTwiggaConfig();
  const res = await fetch(`${cfg.endpoints.auth}/auth/signin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      appId: cfg.appId,
      projectId: cfg.authId,
    }),
  });
  if (!res.ok) {
    throw new Error(`Twigga sign-in failed: HTTP ${res.status}`);
  }
  const body = (await res.json()) as {
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
    authCode?: string;
    AuthCode?: string;
  };
  if (body.accessToken) {
    return tokenCache(body);
  }
  const code = body.authCode ?? body.AuthCode;
  if (!code) {
    throw new Error('Twigga sign-in response missing accessToken');
  }
  return exchangeAuthCode(code);
}

async function refreshAccessToken(refreshToken: string): Promise<TokenCache> {
  const cfg = getTwiggaConfig();
  const res = await fetch(`${cfg.endpoints.auth}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken, appId: cfg.appId }),
  });
  if (!res.ok) {
    throw new Error(`Twigga refresh failed: HTTP ${res.status}`);
  }
  const body = (await res.json()) as {
    accessToken?: string;
    refreshToken?: string;
    expiresIn?: number;
  };
  if (!body.accessToken) {
    throw new Error('Twigga refresh response missing accessToken');
  }
  return {
    accessToken: body.accessToken,
    refreshToken: body.refreshToken ?? refreshToken,
    expiresAtMs: Date.now() + (body.expiresIn ?? 3600) * 1000,
  };
}
