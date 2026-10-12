import { takeOAuthQuery, type AuthPair } from './authFlow';
let response: { pair?: AuthPair; error?: string } | undefined;
/** Called before any router/page diagnostics can retain the URL. */
export function captureOAuthCallback() {
  const query = takeOAuthQuery(window.location.href);
  if (!query.pair && !query.incomplete && !query.loginError) return;
  window.history.replaceState(window.history.state, '', query.cleanUrl);
  response = {
    pair: query.pair,
    error: query.incomplete
      ? '外部登录凭证不完整，请重新登录'
      : query.loginError
        ? '外部身份源登录失败，请检查身份源配置'
        : undefined,
  };
}
export function consumeOAuthCallback() {
  const current = response;
  response = undefined;
  return current;
}
