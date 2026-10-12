import type { ProxyOptions } from 'vite';
import type { IncomingMessage } from 'node:http';
import type { TLSSocket } from 'node:tls';

export function oauth2ForwardedHeaders(request: IncomingMessage) {
  const scheme = (request.socket as TLSSocket).encrypted ? 'https' : 'http';
  const host = request.headers.host || 'localhost';
  const address = new URL(`${scheme}://${host}`);
  return {
    'x-forwarded-proto': scheme,
    'x-forwarded-host': host,
    'x-forwarded-port': address.port || (scheme === 'https' ? '443' : '80'),
  };
}
export function createOAuth2Proxy(callbackPath = '/login/oauth2/code/'): Record<string, ProxyOptions> {
  if (!/^\/(?:[a-zA-Z0-9_-]+\/){2,}$/.test(callbackPath))
    throw new Error('OAuth2 回调代理路径必须为至少两级的绝对路径，以 / 结尾');
  const proxy: ProxyOptions = {
    target: 'http://localhost:8080',
    changeOrigin: false,
    configure(server) {
      server.on('proxyReq', (proxyRequest, request) => {
        for (const [key, value] of Object.entries(oauth2ForwardedHeaders(request))) proxyRequest.setHeader(key, value);
      });
    },
  };
  return {
    '/api/noauth/oauth2Clients': { ...proxy },
    '/oauth2/authorization/': { ...proxy },
    [callbackPath]: { ...proxy },
  };
}
