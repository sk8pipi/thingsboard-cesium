export interface AuthPair {
  token: string;
  refreshToken?: string;
  scope?: string;
}
export type MfaScope = 'PRE_VERIFICATION_TOKEN' | 'MFA_CONFIGURATION_TOKEN';
export function tokenClaims(token: string): { scopes?: string[]; exp?: number } {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part));
  } catch {
    throw new Error('无效的登录凭证');
  }
}
export function authScope(pair: AuthPair): MfaScope | 'SESSION' {
  const claims = tokenClaims(pair.token);
  const scope = pair.scope || claims.scopes?.[0];
  if (!claims.exp || claims.exp * 1000 <= Date.now()) throw new Error('登录凭证已过期');
  if (pair.scope && claims.scopes?.[0] && pair.scope !== claims.scopes[0]) throw new Error('登录凭证范围不一致');
  if (scope === 'PRE_VERIFICATION_TOKEN' || scope === 'MFA_CONFIGURATION_TOKEN') return scope;
  if (!pair.refreshToken || !['SYS_ADMIN', 'TENANT_ADMIN', 'CUSTOMER_USER'].includes(scope || ''))
    throw new Error('登录凭证不完整');
  return 'SESSION';
}
export function takeOAuthQuery(url: string) {
  const parsed = new URL(url);
  const token = parsed.searchParams.get('accessToken');
  const refreshToken = parsed.searchParams.get('refreshToken');
  const loginError = parsed.searchParams.get('loginError');
  for (const key of ['accessToken', 'refreshToken', 'loginError']) parsed.searchParams.delete(key);
  return {
    cleanUrl: parsed.pathname + parsed.search + parsed.hash,
    pair: token && refreshToken ? { token, refreshToken } : undefined,
    loginError,
    incomplete: !!token !== !!refreshToken,
  };
}
