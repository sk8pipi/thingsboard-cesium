import { cloneDraft } from './ruleGraph';
import type { Schema } from './schema';
export const notificationChannels = ['WEB', 'EMAIL', 'SMS', 'SLACK', 'MICROSOFT_TEAMS', 'MOBILE_APP'];
export function mergeConfig(original: any, changes: any): any {
  const result = cloneDraft(original || {});
  for (const [key, value] of Object.entries(changes || {})) {
    Object.defineProperty(result, key, {
      value:
        value && typeof value === 'object' && !Array.isArray(value)
          ? mergeConfig(Object.prototype.hasOwnProperty.call(result, key) ? result[key] : undefined, value)
          : cloneDraft(value),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return result;
}
export function mergeDeliveryTemplates(original: any, enabled: Record<string, boolean>, changes: Record<string, any>) {
  const result = cloneDraft(original || {});
  for (const method of notificationChannels) {
    if (enabled[method]) result[method] = { ...mergeConfig(result[method], changes[method]), method, enabled: true };
    else if (result[method]) result[method].enabled = false;
  }
  return result;
}
export function channelSchema(method: string): Schema {
  const schema: Schema = { body: { label: '正文（支持后端模板变量）', required: true } };
  if (method === 'MOBILE_APP') schema.subject = { label: '标题', required: true };
  if (method === 'MICROSOFT_TEAMS') {
    schema.subject = { label: '标题' };
    schema.themeColor = { label: '主题色（Hex）' };
    schema.button = {
      label: '动作按钮',
      kind: 'object',
      fields: {
        enabled: { label: '启用', kind: 'boolean' },
        text: { label: '文字', required: true, visible: (v) => v.enabled },
        linkType: { label: '链接类型', options: ['LINK', 'DASHBOARD'], required: true, visible: (v) => v.enabled },
        link: { label: '链接', required: true, visible: (v) => v.enabled && v.linkType === 'LINK' },
        dashboardId: { label: '仪表盘UUID', required: true, visible: (v) => v.enabled && v.linkType === 'DASHBOARD' },
        dashboardState: { label: '仪表盘状态', visible: (v) => v.enabled && v.linkType === 'DASHBOARD' },
        setEntityIdInState: {
          label: '在状态中设置实体',
          kind: 'boolean',
          visible: (v) => v.enabled && v.linkType === 'DASHBOARD',
        },
      },
    };
  }
  return schema;
}
