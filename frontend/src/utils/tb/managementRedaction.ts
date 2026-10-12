export function managementSecrets(...objects: any[]): string[] {
  const result = new Set<string>();
  function collect(value: any, key = '') {
    if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) collect(v, k);
    } else if (
      typeof value === 'string' &&
      value.length >= 3 &&
      /password|secret|token|private.?key|api.?key|authorization|credentials/i.test(key)
    )
      result.add(value);
  }
  objects.forEach((v) => collect(v));
  return [...result];
}
export function maskManagementText(text: string, secrets: string[] = []) {
  let result = text
    .replace(/(?:rtsp|rtsps):\/\/\S+/gi, '[视频源地址已隐藏]')
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer ***')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '***');
  for (const secret of secrets) result = result.split(secret).join('***');
  return result.replace(
    /((?:password|accessToken|apiKey|secretAccessKey|botToken|authorization|clientSecret)\s*["']?\s*[:=]\s*["']?)[^\s,"';}]+/gi,
    '$1***',
  );
}
