import { cloneDraft } from './ruleGraph';
import type { Schema, FieldSchema } from './schema';
export const scadaNamespace = 'https://thingsboard.io/svg';
export const propertyTypes = [
  'text',
  'number',
  'password',
  'textarea',
  'switch',
  'select',
  'radios',
  'datetime',
  'image',
  'javascript',
  'json',
  'html',
  'css',
  'markdown',
  'color',
  'color_settings',
  'font',
  'units',
  'icon',
  'fieldset',
  'array',
  'htmlSection',
];
export const valueTypes = ['STRING', 'INTEGER', 'DOUBLE', 'BOOLEAN', 'JSON'];
export function parseSymbol(svg: string) {
  if (typeof svg !== 'string' || svg.length > 2_000_000) throw new Error('SVG须为文本且不超过2MB');
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  if (doc.querySelector('parsererror') || doc.documentElement.localName !== 'svg') throw new Error('SVG XML无效');
  return doc;
}
export function symbolMetadata(svg: string) {
  const doc = parseSymbol(svg),
    node = Array.from(doc.getElementsByTagName('*')).find(
      (e) => e.localName === 'metadata' && e.namespaceURI === scadaNamespace,
    );
  if (node) return JSON.parse(node.textContent || '{}');
  return { title: '', widgetSizeX: 3, widgetSizeY: 3, tags: [], behavior: [], properties: [] };
}
export function symbolTags(svg: string) {
  return [
    ...new Set(
      Array.from(parseSymbol(svg).getElementsByTagName('*'))
        .map((e) => e.getAttributeNS(scadaNamespace, 'tag') || e.getAttribute('tb:tag'))
        .filter(Boolean),
    ),
  ] as string[];
}
export function serializeSymbol(svg: string, metadata: any) {
  validateMetadata(metadata);
  const doc = parseSymbol(svg);
  doc.documentElement.setAttribute('xmlns:tb', scadaNamespace);
  const existing = Array.from(doc.getElementsByTagName('*')).filter(
    (e) => e.localName === 'metadata' && e.namespaceURI === scadaNamespace,
  );
  existing.forEach((e) => e.remove());
  const node = doc.createElementNS(scadaNamespace, 'tb:metadata');
  // Text节点使]]>也可往返，不依赖不安全的XML字符串拼接。
  node.appendChild(doc.createTextNode(JSON.stringify(metadata, null, 2)));
  doc.documentElement.insertBefore(node, doc.documentElement.firstChild);
  return new XMLSerializer().serializeToString(doc.documentElement);
}
export function sanitizeSymbol(svg: string) {
  const doc = parseSymbol(svg);
  Array.from(doc.getElementsByTagName('*')).forEach((e) => {
    if (
      ['script', 'foreignObject', 'iframe', 'object', 'embed'].includes(e.localName) ||
      (e.localName === 'metadata' && e.namespaceURI === scadaNamespace)
    ) {
      e.remove();
      return;
    }
    for (const a of Array.from(e.attributes)) {
      if (/^on/i.test(a.localName) || (['href', 'src'].includes(a.localName) && !a.value.startsWith('#')))
        e.removeAttributeNode(a);
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}
export function validateMetadata(m: any) {
  if (!m?.title?.trim()) throw new Error('请填写符号标题');
  if (!Number.isInteger(m.widgetSizeX) || m.widgetSizeX < 1 || !Number.isInteger(m.widgetSizeY) || m.widgetSizeY < 1)
    throw new Error('部件网格尺寸须为正整数');
  for (const key of ['tags', 'behavior', 'properties']) if (!Array.isArray(m[key])) throw new Error(key + '须为列表');
  for (const key of ['behavior', 'properties']) {
    const ids = new Set<string>();
    for (const item of m[key]) {
      if (!item.id?.trim() || !item.name?.trim() || ids.has(item.id)) throw new Error(key + '需唯一ID及名称');
      ids.add(item.id);
    }
  }
  for (const b of m.behavior)
    if (
      !['value', 'action', 'widgetAction'].includes(b.type) ||
      (b.type !== 'widgetAction' && !valueTypes.includes(b.valueType))
    )
      throw new Error('行为类型或值类型无效');
  for (const p of m.properties)
    if (!propertyTypes.includes(p.type) || (p.type === 'array' && !propertyTypes.includes(p.arrayItemType)))
      throw new Error('属性类型无效');
  const tags = new Set();
  for (const t of m.tags) {
    if (!t.tag || tags.has(t.tag)) throw new Error('标签名称需唯一');
    tags.add(t.tag);
  }
}
export const rpcSchema: Schema = {
  method: { label: 'RPC方法', required: true },
  requestTimeout: { label: '超时（毫秒）', kind: 'number', min: 1000, max: 120000 },
  requestPersistent: { label: '持久RPC', kind: 'boolean' },
  persistentPollingInterval: { label: '轮询间隔（毫秒）', kind: 'number', min: 1000, max: 60000 },
};
export const getSettingsSchema: Schema = {
  action: {
    label: '取值动作',
    options: [
      'DO_NOTHING',
      'EXECUTE_RPC',
      'GET_ATTRIBUTE',
      'GET_TIME_SERIES',
      'GET_ALARM_STATUS',
      'GET_DASHBOARD_STATE',
      'GET_DASHBOARD_STATE_OBJECT',
    ],
    required: true,
  },
  defaultValue: { label: '默认值', kind: 'scalar' },
  executeRpc: { label: 'RPC', kind: 'object', fields: rpcSchema, visible: (v) => v.action === 'EXECUTE_RPC' },
  getAttribute: {
    label: '属性',
    kind: 'object',
    fields: {
      key: { label: '键', required: true },
      scope: { label: '范围', options: ['CLIENT_SCOPE', 'SERVER_SCOPE', 'SHARED_SCOPE'] },
    },
    visible: (v) => v.action === 'GET_ATTRIBUTE',
  },
  getTimeSeries: {
    label: '遥测',
    kind: 'object',
    fields: { key: { label: '键', required: true } },
    visible: (v) => v.action === 'GET_TIME_SERIES',
  },
  getAlarmStatus: {
    label: '活跃告警过滤',
    kind: 'object',
    fields: {
      severityList: {
        label: '级别',
        kind: 'list',
        item: { label: '级别', options: ['CRITICAL', 'MAJOR', 'MINOR', 'WARNING', 'INDETERMINATE'] },
      },
      typeList: { label: '类型', kind: 'list', item: { label: '类型' } },
    },
    visible: (v) => v.action === 'GET_ALARM_STATUS',
  },
  dataToValue: {
    label: '数据转换',
    kind: 'object',
    fields: {
      type: { label: '转换', options: ['NONE', 'FUNCTION'] },
      compareToValue: { label: '布尔比较值', kind: 'scalar' },
      dataToValueFunction: {
        label: '转换函数（data）',
        kind: 'function',
        multiline: true,
        visible: (v) => v.type === 'FUNCTION',
      },
    },
  },
};
export const setSettingsSchema: Schema = {
  action: { label: '写入动作', required: true, options: ['EXECUTE_RPC', 'SET_ATTRIBUTE', 'ADD_TIME_SERIES'] },
  executeRpc: { label: 'RPC', kind: 'object', fields: rpcSchema, visible: (v) => v.action === 'EXECUTE_RPC' },
  setAttribute: {
    label: '属性',
    kind: 'object',
    fields: {
      key: { label: '键', required: true },
      scope: { label: '范围', options: ['SERVER_SCOPE', 'SHARED_SCOPE'], required: true },
    },
    visible: (v) => v.action === 'SET_ATTRIBUTE',
  },
  putTimeSeries: {
    label: '遥测',
    kind: 'object',
    fields: { key: { label: '键', required: true } },
    visible: (v) => v.action === 'ADD_TIME_SERIES',
  },
  valueToData: {
    label: '值转换',
    kind: 'object',
    fields: {
      type: { label: '转换', options: ['VALUE', 'CONSTANT', 'FUNCTION', 'NONE'] },
      constantValue: { label: '常量', kind: 'scalar', visible: (v) => v.type === 'CONSTANT' },
      valueToDataFunction: {
        label: '转换函数（value）',
        kind: 'function',
        multiline: true,
        visible: (v) => v.type === 'FUNCTION',
      },
    },
  },
};
const propertyFields: Schema = {
  id: { label: 'ID', required: true },
  name: { label: '名称', required: true },
  type: { label: '类型', options: propertyTypes, required: true },
  hint: { label: '提示' },
  group: { label: '组' },
  required: { label: '必填', kind: 'boolean' },
  default: { label: '默认值', kind: 'scalar', secretWhen: (p) => p.type === 'password' },
  min: { label: '最小', kind: 'number' },
  max: { label: '最大', kind: 'number' },
  step: { label: '步长', kind: 'number' },
  rows: { label: '行数', kind: 'number' },
  multiple: { label: '多选', kind: 'boolean' },
  items: {
    label: '选项',
    kind: 'list',
    item: {
      label: '选项',
      kind: 'object',
      fields: { label: { label: '名称' }, value: { label: '值', kind: 'scalar' } },
    },
  },
  arrayItemType: { label: '数组元素类型', options: propertyTypes },
  condition: { label: '显示条件函数（property,model）', multiline: true },
  disableOnProperty: { label: '禁用依赖属性' },
  visible: { label: '显示', kind: 'boolean' },
  disabled: { label: '禁用', kind: 'boolean' },
  htmlContent: { label: 'HTML区块', multiline: true },
};
export const metadataSchema: Schema = {
  title: { label: '标题', required: true },
  description: { label: '说明', multiline: true },
  searchTags: { label: '搜索标签', kind: 'list', item: { label: '标签' } },
  widgetSizeX: { label: '网格宽', kind: 'number', min: 1, integer: true, required: true },
  widgetSizeY: { label: '网格高', kind: 'number', min: 1, integer: true, required: true },
  stateRenderFunction: { label: '全局渲染函数（ctx,svg）', multiline: true },
  tags: {
    label: 'SVG标签',
    kind: 'list',
    item: {
      label: '标签',
      kind: 'object',
      fields: {
        tag: { label: 'tb:tag', required: true },
        stateRenderFunction: { label: '渲染函数（ctx,element）', multiline: true },
        actions: {
          label: '点击行为',
          kind: 'object',
          fields: {
            click: {
              label: 'click',
              kind: 'object',
              fields: { actionFunction: { label: '函数（ctx,element,event）', multiline: true } },
            },
          },
        },
      },
    },
  },
  behavior: {
    label: '行为',
    kind: 'list',
    item: {
      label: '行为',
      kind: 'object',
      fields: {
        id: { label: 'ID', required: true },
        name: { label: '名称', required: true },
        hint: { label: '提示' },
        group: { label: '组' },
        type: { label: '行为类型', options: ['value', 'action', 'widgetAction'], required: true },
        valueType: { label: '值类型', options: valueTypes, visible: (v) => v.type !== 'widgetAction' },
        trueLabel: { label: 'True标签' },
        falseLabel: { label: 'False标签' },
        stateLabel: { label: '状态标签' },
        defaultGetValueSettings: {
          label: '取值配置',
          kind: 'object',
          fields: getSettingsSchema,
          visible: (v) => v.type === 'value',
        },
        defaultSetValueSettings: {
          label: '写入配置',
          kind: 'object',
          fields: setSettingsSchema,
          visible: (v) => v.type === 'action',
        },
        defaultWidgetActionSettings: {
          label: '部件动作（此独立宿主保留配置）',
          kind: 'object',
          fields: {
            type: { label: '动作类型' },
            targetDashboardStateId: { label: '目标状态' },
            targetDashboardId: { label: '仪表盘ID' },
          },
          visible: (v) => v.type === 'widgetAction',
        },
      },
    },
  },
  properties: { label: '动态属性', kind: 'list', item: { label: '属性', kind: 'object', fields: propertyFields } },
};
export function defaultGet(b: any) {
  return {
    action: 'DO_NOTHING',
    defaultValue: b.valueType === 'BOOLEAN' ? false : b.valueType === 'STRING' ? '' : b.valueType === 'JSON' ? {} : 0,
    executeRpc: { method: 'getState', requestTimeout: 5000, requestPersistent: false, persistentPollingInterval: 1000 },
    getAttribute: { key: 'state', scope: null },
    getTimeSeries: { key: 'state' },
    getAlarmStatus: { severityList: null, typeList: null },
    dataToValue: { type: 'NONE', compareToValue: true },
    ...cloneDraft(b.defaultGetValueSettings || {}),
  };
}
export function defaultSet(b: any) {
  return {
    action: 'EXECUTE_RPC',
    executeRpc: { method: 'setState', requestTimeout: 5000, requestPersistent: false, persistentPollingInterval: 1000 },
    setAttribute: { key: 'state', scope: 'SERVER_SCOPE' },
    putTimeSeries: { key: 'state' },
    valueToData: { type: b.valueType === 'BOOLEAN' ? 'CONSTANT' : 'VALUE', constantValue: false },
    ...cloneDraft(b.defaultSetValueSettings || {}),
  };
}
export function defaultProperties(properties: any[]): any {
  return Object.fromEntries(
    properties
      .filter((p) => p.type !== 'htmlSection')
      .map((p) => [
        p.id,
        p.type === 'array'
          ? []
          : p.type === 'fieldset'
            ? defaultProperties(p.properties || [])
            : cloneDraft(p.default ?? (p.type === 'switch' ? false : p.type === 'number' ? 0 : '')),
      ]),
  );
}
export function propertySchema(properties: any[], conditions: any = {}): Schema {
  return Object.fromEntries(
    properties.filter((p) => p.type !== 'htmlSection').map((p) => [p.id, propertyField(p, conditions)]),
  );
}
function propertyField(p: any, conditions: any): FieldSchema {
  const f: FieldSchema = {
    label: p.name || p.id,
    required: p.required,
    default: p.default,
    visible: () => p.visible !== false && conditions[p.id] !== false,
  };
  if (p.type === 'fieldset') return { ...f, kind: 'object', fields: propertySchema(p.properties || [], conditions) };
  if (p.type === 'array')
    return { ...f, kind: 'list', item: propertyField({ ...p, type: p.arrayItemType, required: false }, conditions) };
  if (p.type === 'password') return { ...f, kind: 'secret' };
  if (p.type === 'switch') return { ...f, kind: 'boolean' };
  if (['number', 'datetime'].includes(p.type)) return { ...f, kind: 'number', min: p.min, max: p.max };
  if (['font', 'color_settings'].includes(p.type))
    return {
      ...f,
      kind: 'object',
      fields:
        p.type === 'font'
          ? {
              family: { label: '字体' },
              size: { label: '字号', kind: 'number' },
              sizeUnit: { label: '单位' },
              weight: { label: '粗细' },
              style: { label: '样式' },
              lineHeight: { label: '行高' },
            }
          : { type: { label: '类型' }, color: { label: '颜色' } },
    };
  return { ...f, multiline: ['textarea', 'javascript', 'json', 'html', 'css', 'markdown'].includes(p.type) };
}
export function frameMetadata(m: any) {
  return {
    stateRenderFunction: m.stateRenderFunction,
    tags: m.tags.map((t: any) => ({
      tag: t.tag,
      stateRenderFunction: t.stateRenderFunction,
      actions: cloneDraft(t.actions || {}),
    })),
    behavior: m.behavior.map((b: any) => ({ id: b.id, type: b.type, valueType: b.valueType })),
    properties: frameProperties(m.properties),
  };
}
function frameProperties(properties: any[]): any[] {
  return properties
    .filter((p) => p.type !== 'password' && p.arrayItemType !== 'password')
    .map((p) => ({ ...p, default: undefined, properties: p.properties ? frameProperties(p.properties) : undefined }));
}

export function safePropertyValues(value: any, definitions: any[]): any {
  return Object.fromEntries(
    definitions
      .filter((p) => !['password', 'htmlSection'].includes(p.type))
      .map((p) => {
        const current = value?.[p.id];
        if (p.type === 'fieldset') return [p.id, safePropertyValues(current, p.properties || [])];
        if (p.type === 'array') {
          if (p.arrayItemType === 'password') return [p.id, []];
          return [
            p.id,
            p.arrayItemType === 'fieldset'
              ? (Array.isArray(current) ? current : []).map((item) => safePropertyValues(item, p.properties || []))
              : cloneDraft(current),
          ];
        }
        return [p.id, cloneDraft(current)];
      }),
  );
}
export function bridgeMessage(data: any, channel: string, generation: number) {
  if (
    !data ||
    data.channel !== channel ||
    data.generation !== generation ||
    !['ready', 'error', 'action', 'conditions', 'converted', 'icon'].includes(data.type)
  )
    return false;
  try {
    if (JSON.stringify(data).length > 64_000) return false;
  } catch {
    return false;
  }
  return (
    data.type !== 'action' ||
    (typeof data.behaviorId === 'string' && typeof data.requestId === 'string' && data.requestId.length < 100)
  );
}
