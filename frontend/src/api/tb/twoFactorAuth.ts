import { defHttp } from '/@/utils/http/axios';
import type { AuthPair } from '/@/utils/tb/authFlow';
export type Provider = 'TOTP' | 'EMAIL' | 'SMS' | 'BACKUP_CODE';
export interface ProviderConfig extends Record<string, any> {
  providerType: Provider;
  useByDefault?: boolean;
}
export interface AccountTwoFa {
  configs: Partial<Record<Provider, ProviderConfig>>;
}
const options = (token?: string) => ({ withToken: !token, errorMessageMode: 'none' as const });
const headers = (token?: string) => (token ? { 'X-Authorization': `Bearer ${token}` } : undefined);
export function getTwoFaSettings() {
  return defHttp.get<Record<string, any>>({ url: '/api/2fa/settings' });
}
export function saveTwoFaSettings(data: any) {
  return defHttp.postJson({ url: '/api/2fa/settings', data });
}
export function getTwoFaProviders(token?: string) {
  return defHttp.get<Provider[]>({ url: '/api/2fa/providers', headers: headers(token) }, options(token));
}
export function getAccountTwoFa(token?: string) {
  return defHttp.get<AccountTwoFa>({ url: '/api/2fa/account/settings', headers: headers(token) }, options(token));
}
export function generateTwoFa(provider: Provider, token?: string) {
  return defHttp.postJson<ProviderConfig>(
    { url: `/api/2fa/account/config/generate?providerType=${provider}`, headers: headers(token) },
    options(token),
  );
}
export function submitTwoFa(data: ProviderConfig, token?: string) {
  return defHttp.postJson<ProviderConfig>(
    { url: '/api/2fa/account/config/submit', data, headers: headers(token) },
    options(token),
  );
}
export function enrollTwoFa(data: ProviderConfig, code: string, token?: string) {
  return defHttp.postJson<AccountTwoFa>(
    { url: `/api/2fa/account/config?verificationCode=${encodeURIComponent(code)}`, data, headers: headers(token) },
    options(token),
  );
}
export function defaultTwoFa(provider: Provider) {
  return defHttp.put({
    url: `/api/2fa/account/config?providerType=${provider}`,
    data: { useByDefault: true },
    headers: { 'Content-Type': 'application/json' },
  });
}
export function deleteTwoFa(provider: Provider) {
  return defHttp.delete({ url: `/api/2fa/account/config?providerType=${provider}` });
}
export function getLoginTwoFa(token: string) {
  return defHttp.get<any>({ url: '/api/auth/2fa/providers', headers: headers(token) }, options(token));
}
export function sendTwoFaCode(provider: Provider, token: string) {
  return defHttp.postJson<any>(
    { url: `/api/auth/2fa/verification/send?providerType=${provider}`, headers: headers(token) },
    options(token),
  );
}
export function checkTwoFaCode(provider: Provider, code: string, token: string) {
  return defHttp.postJson<AuthPair>(
    {
      url: `/api/auth/2fa/verification/check?providerType=${provider}&verificationCode=${encodeURIComponent(code)}`,
      headers: headers(token),
    },
    options(token),
  );
}
export function finishTwoFaEnrollment(token: string) {
  return defHttp.postJson<AuthPair>({ url: '/api/auth/2fa/login', headers: headers(token) }, options(token));
}
