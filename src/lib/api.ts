import { auth } from './firebase';

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'SwiftMM',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let bearer = options.token && options.token !== 'cookie-session' ? options.token : null;
  if (!bearer && auth.currentUser) {
    bearer = await auth.currentUser.getIdToken();
  }
  if (bearer) {
    headers['Authorization'] = `Bearer ${bearer}`;
  }

  const res = await fetch(path, {
    method: options.method ?? 'GET',
    credentials: 'include',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export type OtpPurpose = 'signup' | 'reset_password';

export async function getOtpStatus(): Promise<{
  smtpConfigured: boolean;
  fromName: string;
}> {
  return apiRequest('/api/auth/otp-status');
}

export async function sendAuthOtp(
  email: string,
  purpose: OtpPurpose,
  username?: string
): Promise<{
  ok: boolean;
  challengeToken: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
}> {
  return apiRequest('/api/auth/send-otp', {
    method: 'POST',
    body: { email, purpose, ...(username ? { username } : {}) },
  });
}

export async function verifyAuthOtp(params: {
  email: string;
  purpose: OtpPurpose;
  code: string;
  challengeToken: string;
}): Promise<{
  ok: boolean;
  verificationToken: string;
  expiresAt: number;
}> {
  return apiRequest('/api/auth/verify-otp', {
    method: 'POST',
    body: params,
  });
}
