/** Request bodies may contain arbitrary device credentials. Keep diagnostics without payloads. */
export function safeAjaxError(error: any) {
  const config = error?.response?.config || error?.config || {};
  return {
    message: `HTTP ${error?.response?.status || 'request failed'}`,
    url: String(config.url || '').split('?')[0],
    detail: JSON.stringify({ method: config.method || 'get', status: error?.response?.status }),
  };
}
