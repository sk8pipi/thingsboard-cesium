export interface Sample {
  ts: number;
  value: any;
}
export function samples(value: any): Sample[] {
  const data = Array.isArray(value) ? value : value?.data;
  return Array.isArray(data)
    ? data.filter((v) => v && Number.isFinite(Number(v.ts))).map((v) => ({ ts: Number(v.ts), value: v.value }))
    : [];
}
export function latestValues(data: any): Record<string, any> {
  return Object.fromEntries(
    Object.entries(data || {}).map(([k, v]) => [k, samples(v).sort((a, b) => b.ts - a.ts)[0]?.value]),
  );
}
export function mergeState(attributes: any[], telemetry: any) {
  const values: Record<string, Sample> = Object.fromEntries(
    attributes.map((v) => [v.key, { ts: v.lastUpdateTs || 0, value: v.value }]),
  );
  for (const [key, data] of Object.entries(telemetry || {})) {
    const sample = samples(data).sort((a, b) => b.ts - a.ts)[0];
    if (sample && (!values[key] || sample.ts > values[key].ts)) values[key] = sample;
  }
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v.value]));
}
export function connectionState(value: any) {
  if (value.active === undefined) return '未知';
  const active = value.active === true || value.active === 'true';
  return active && (!value.lastDisconnectTime || Number(value.lastConnectTime) > Number(value.lastDisconnectTime))
    ? '在线'
    : '离线';
}
