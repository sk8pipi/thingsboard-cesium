import { defHttp } from '/@/utils/http/axios';

export const edgeEventHasContent = (event: any) => event.type !== 'ADMIN_SETTINGS' && event.action !== 'DELETED';
const bodyActions = [
  'POST_ATTRIBUTES',
  'ATTRIBUTES_UPDATED',
  'ATTRIBUTES_DELETED',
  'TIMESERIES_UPDATED',
  'RPC_CALL',
  'CREDENTIALS_UPDATED',
];
const paths: Record<string, string> = {
  DASHBOARD: 'dashboard',
  ALARM: 'alarm',
  RULE_CHAIN: 'ruleChain',
  EDGE: 'edge',
  USER: 'user',
  CUSTOMER: 'customer',
  TENANT: 'tenant',
  ASSET: 'asset',
  DEVICE: 'device',
  ENTITY_VIEW: 'entityView',
  WIDGET_TYPE: 'widgetType',
  WIDGETS_BUNDLE: 'widgetsBundle',
  DEVICE_PROFILE: 'deviceProfile',
  ASSET_PROFILE: 'assetProfile',
  TENANT_PROFILE: 'tenantProfile',
  OTA_PACKAGE: 'otaPackage',
  QUEUE: 'queues',
};
const secretKey = /token|secret|password|credentials|private.?key|cert|authorization|api.?key|routing.?key/i;
/** Event details are explicit, escaped text. Credential events never expose their payload. */
export function maskEventContent(value: any, depth = 0): any {
  if (depth > 25) return '[嵌套内容过深]';
  if (typeof value === 'string') {
    try {
      return maskEventContent(JSON.parse(value), depth + 1);
    } catch {
      return value;
    }
  }
  if (Array.isArray(value)) return value.map((v) => maskEventContent(v, depth + 1));
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [
        key,
        secretKey.test(key) || (key === 'value' && typeof value.key === 'string' && secretKey.test(value.key))
          ? '[已隐藏凭证]'
          : maskEventContent(v, depth + 1),
      ]),
    );
  return value;
}
function eventBody(value: any) {
  if (typeof value === 'string') {
    try {
      return maskEventContent(JSON.parse(value));
    } catch {
      return '[无法安全解析的正文已隐藏]';
    }
  }
  return maskEventContent(value);
}
export async function readEdgeEventContent(event: any) {
  if (!edgeEventHasContent(event)) throw new Error('此事件不提供正文');
  if (event.action === 'CREDENTIALS_UPDATED' || event.action === 'CREDENTIALS_REQUEST')
    return { source: '凭证事件', content: '[凭证正文已隐藏]' };
  if (event.type === 'RELATION' || bodyActions.includes(event.action))
    return { source: '事件正文', content: eventBody(event.body) };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(event.entityId || ''))
    throw new Error('事件实体 UUID 无效');
  const url =
    event.type === 'RULE_CHAIN_METADATA'
      ? `/api/ruleChain/${event.entityId}/metadata`
      : paths[event.type]
        ? `/api/${paths[event.type]}/${event.entityId}`
        : undefined;
  if (!url) return { source: '事件正文（未提供实体目录）', content: eventBody(event.body) };
  const entity = await defHttp.get({ url });
  return { source: '当前实体配置（不是当时的下行快照）', content: maskEventContent(entity) };
}
