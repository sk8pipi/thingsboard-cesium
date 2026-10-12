import type { Schema } from './schema';
import { validateSchema } from './schema';
export const vcTypes = [
  'ASSET',
  'DEVICE',
  'ENTITY_VIEW',
  'DASHBOARD',
  'CUSTOMER',
  'DEVICE_PROFILE',
  'ASSET_PROFILE',
  'RULE_CHAIN',
  'WIDGET_TYPE',
  'WIDGETS_BUNDLE',
  'TB_RESOURCE',
  'OTA_PACKAGE',
  'NOTIFICATION_TEMPLATE',
  'NOTIFICATION_TARGET',
  'NOTIFICATION_RULE',
  'AI_MODEL',
];
const noRelated = new Set([
    'NOTIFICATION_TEMPLATE',
    'NOTIFICATION_TARGET',
    'NOTIFICATION_RULE',
    'TB_RESOURCE',
    'OTA_PACKAGE',
    'AI_MODEL',
  ]),
  withFields = new Set(['DEVICE', 'ASSET', 'DEVICE_PROFILE', 'ASSET_PROFILE', 'CUSTOMER']);
export const uuidPattern = '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$';
export function validateBranch(branch: string) {
  if (
    typeof branch !== 'string' ||
    !branch.trim() ||
    /[\s~^:\\]/.test(branch) ||
    branch.includes('..') ||
    branch.endsWith('/') ||
    branch.endsWith('.lock')
  )
    throw new Error('分支名称无效');
}
export function relatedSchema(type: string, restore = false, info?: any): Schema {
  const prefix = restore ? 'load' : 'save',
    result: Schema = {};
  for (const [name, label] of [
    ['Relations', '关系'],
    ['Attributes', '属性'],
    ['Credentials', '设备凭证'],
    ['CalculatedFields', '计算字段'],
  ]) {
    const allowed =
      name === 'Credentials'
        ? type === 'DEVICE'
        : name === 'CalculatedFields'
          ? withFields.has(type)
          : !noRelated.has(type);
    if (allowed && (!info || info['has' + name])) result[prefix + name] = { label, kind: 'boolean' };
  }
  return result;
}
export function relatedDefaults(type: string, restore = false) {
  return Object.fromEntries(Object.keys(relatedSchema(type, restore)).map((key) => [key, true]));
}
export function vcTypeSchema(type: string, restore = false): Schema {
  return {
    ...relatedSchema(type, restore),
    ...(restore
      ? {
          removeOtherEntities: { label: '删除该类型中版本以外的现存实体（谨慎）', kind: 'boolean' as const },
          findExistingEntityByName: { label: '按名称匹配现有实体', kind: 'boolean' as const },
        }
      : {
          syncStrategy: { label: '此类型同步策略（不填沿用总体）', options: ['MERGE', 'OVERWRITE'] },
          allEntities: { label: '保存全部实体', kind: 'boolean' as const },
          entityIds: {
            label: '指定实体UUID',
            kind: 'list' as const,
            visible: (v: any) => !v.allEntities,
            item: { label: 'UUID', required: true, pattern: uuidPattern },
          },
        }),
  };
}
export function validateVcRequest(v: any, restore = false) {
  if (!(restore ? ['SINGLE_ENTITY', 'ENTITY_TYPE'] : ['SINGLE_ENTITY', 'COMPLEX']).includes(v.type))
    throw new Error('不支持的版本操作范围');
  if (restore) {
    if (!v.versionId?.trim()) throw new Error('请选择版本');
  } else {
    if (!v.versionName?.trim()) throw new Error('请输入提交说明');
    validateBranch(v.branch || '');
    if (v.type === 'COMPLEX' && !['MERGE', 'OVERWRITE'].includes(v.syncStrategy))
      throw new Error('请选择有效的总体同步策略');
  }
  if (v.type === 'SINGLE_ENTITY') {
    const entity = restore ? v.externalEntityId : v.entityId;
    if (!vcTypes.includes(entity?.entityType) || !new RegExp(uuidPattern).test(entity?.id || ''))
      throw new Error('实体类型或UUID无效');
    validateRelatedConfig(entity.entityType, v.config, restore);
  } else {
    if (!Object.keys(v.entityTypes || {}).length) throw new Error('至少选择一个实体类型');
    for (const [type, config] of Object.entries(v.entityTypes)) {
      if (!vcTypes.includes(type)) throw new Error('不支持的实体类型');
      validateRelatedConfig(type, config, restore);
      const errors = validateSchema(config, vcTypeSchema(type, restore));
      if (errors.length) throw new Error(errors[0]);
      if (!restore && !(config as any).allEntities && !(config as any).entityIds?.length)
        throw new Error('请填写所选实体UUID或选择全部实体');
    }
  }
}
function validateRelatedConfig(type: string, config: any, restore: boolean) {
  if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('版本配置无效');
  const allowed = relatedSchema(type, restore),
    prefix = restore ? 'load' : 'save';
  for (const name of ['Relations', 'Attributes', 'Credentials', 'CalculatedFields']) {
    const key = prefix + name;
    if (config[key] !== undefined && typeof config[key] !== 'boolean') throw new Error('关联数据选项须为布尔值');
    if (!allowed[key] && config[key]) throw new Error('该实体类型不支持所选关联数据');
  }
}
