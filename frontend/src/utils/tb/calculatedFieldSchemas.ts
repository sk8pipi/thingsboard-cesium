import { validateSchema, type FieldSchema, type Schema } from './schema';
export const fieldTypes = [
  'SIMPLE',
  'SCRIPT',
  'GEOFENCING',
  'PROPAGATION',
  'RELATED_ENTITIES_AGGREGATION',
  'ENTITY_AGGREGATION',
];
export const fieldTypeLabels = {
  SIMPLE: '表达式',
  SCRIPT: '脚本',
  GEOFENCING: '地理围栏',
  PROPAGATION: '传播',
  RELATED_ENTITIES_AGGREGATION: '相关实体聚合',
  ENTITY_AGGREGATION: '实体聚合',
  ALARM: '报警规则',
};
const text = (label: string, required = false): FieldSchema => ({ label, required });
const num = (label: string, min = 0, required = false): FieldSchema => ({
  label,
  kind: 'number',
  min,
  integer: true,
  required,
});
const bool = (label: string): FieldSchema => ({ label, kind: 'boolean' });
const choices = (label: string, options: string[], required = true): FieldSchema => ({ label, options, required });
const obj = (label: string, fields: Schema, required = true): FieldSchema => ({
  label,
  kind: 'object',
  fields,
  required,
});
const list = (label: string, item: FieldSchema, required = false): FieldSchema => ({
  label,
  kind: 'list',
  item,
  required,
});
const map = (label: string, item: FieldSchema, required = true): FieldSchema => ({
  label,
  kind: 'map',
  item,
  required,
});
const scopes = ['CLIENT_SCOPE', 'SHARED_SCOPE', 'SERVER_SCOPE'];
const entity = obj(
  '固定来源实体（不配置即当前实体）',
  { entityType: choices('实体类型', ['DEVICE', 'ASSET', 'CUSTOMER', 'TENANT']), id: text('实体 UUID', true) },
  false,
);
const relation = obj('关系', { direction: choices('方向', ['FROM', 'TO']), relationType: text('关系类型', true) });
const dynamic = obj(
  '动态来源',
  {
    type: choices('来源类型', ['CURRENT_OWNER', 'RELATION_PATH_QUERY']),
    levels: { ...list('关系路径', relation, true), visible: (v) => v.type === 'RELATION_PATH_QUERY' },
  },
  false,
);
export const immediateOutput = () => ({
  type: 'TIME_SERIES',
  strategy: { type: 'IMMEDIATE', ttl: 0, saveTimeSeries: true, saveLatest: true, sendWsUpdate: true, processCfs: true },
});
const outputDrafts = new WeakMap<object, Record<string, any>>();
export function changeOutputType(output: any, next: string, previous: string) {
  if (!output.strategy || output.strategy.type !== 'IMMEDIATE') return;
  const drafts = outputDrafts.get(output) || {};
  drafts[previous] = JSON.parse(JSON.stringify(output.strategy));
  outputDrafts.set(output, drafts);
  if (drafts[next]) {
    output.strategy = drafts[next];
    return;
  }
  const strategy = {
    ...output.strategy,
    ...(next === 'ATTRIBUTES'
      ? { saveAttribute: true, updateAttributesOnlyOnValueChange: false, sendAttributesUpdatedNotification: true }
      : { saveTimeSeries: true, saveLatest: true, ttl: 0 }),
  };
  for (const key of next === 'ATTRIBUTES'
    ? ['saveTimeSeries', 'saveLatest', 'ttl']
    : ['saveAttribute', 'updateAttributesOnlyOnValueChange', 'sendAttributesUpdatedNotification'])
    delete strategy[key];
  output.strategy = strategy;
}
function outputSchema(simple: boolean, outputType = 'TIME_SERIES'): FieldSchema {
  return obj('输出', {
    type: { ...choices('输出类型', ['TIME_SERIES', 'ATTRIBUTES']), onChange: changeOutputType },
    scope: { ...choices('属性范围', ['SERVER_SCOPE', 'SHARED_SCOPE']), visible: (v) => v.type === 'ATTRIBUTES' },
    ...(simple ? { name: text('输出键名', true) } : {}),
    decimalsByDefault: { ...num('默认小数位'), max: 15 },
    strategy: {
      ...obj(
        '输出策略（旧配置缺省时沿用规则链）',
        {
          type: {
            ...choices('策略', ['IMMEDIATE', 'RULE_CHAIN']),
            onChange: (v) => {
              if (v.type === 'IMMEDIATE') {
                const defaults =
                  outputType === 'ATTRIBUTES'
                    ? {
                        saveAttribute: true,
                        updateAttributesOnlyOnValueChange: false,
                        sendAttributesUpdatedNotification: true,
                      }
                    : { ttl: 0, saveTimeSeries: true, saveLatest: true };
                Object.entries({ ...defaults, sendWsUpdate: true, processCfs: true }).forEach(([k, d]) => {
                  if (v[k] === undefined) v[k] = d;
                });
              }
            },
          },
          ttl: { ...num('遥测 TTL（秒）'), visible: (v) => v.type === 'IMMEDIATE' && outputType === 'TIME_SERIES' },
          saveTimeSeries: {
            ...bool('保存历史遥测'),
            visible: (v) => v.type === 'IMMEDIATE' && outputType === 'TIME_SERIES',
          },
          saveLatest: { ...bool('保存最新值'), visible: (v) => v.type === 'IMMEDIATE' && outputType === 'TIME_SERIES' },
          sendWsUpdate: { ...bool('推送 WebSocket 更新'), visible: (v) => v.type === 'IMMEDIATE' },
          processCfs: { ...bool('继续处理计算字段'), visible: (v) => v.type === 'IMMEDIATE' },
          updateAttributesOnlyOnValueChange: {
            ...bool('属性仅变化时更新'),
            visible: (v) => v.type === 'IMMEDIATE' && outputType === 'ATTRIBUTES',
          },
          sendAttributesUpdatedNotification: {
            ...bool('发送属性更新通知'),
            visible: (v) => v.type === 'IMMEDIATE' && outputType === 'ATTRIBUTES',
          },
          saveAttribute: { ...bool('保存属性'), visible: (v) => v.type === 'IMMEDIATE' && outputType === 'ATTRIBUTES' },
        },
        false,
      ),
      default: { type: 'RULE_CHAIN' },
    },
  });
}
function argumentsSchema(type: string): FieldSchema {
  const fixed = ['ENTITY_AGGREGATION', 'RELATED_ENTITIES_AGGREGATION'].includes(type);
  const types =
    type === 'ENTITY_AGGREGATION'
      ? ['TS_LATEST']
      : type === 'SCRIPT'
        ? ['TS_LATEST', 'ATTRIBUTE', 'TS_ROLLING']
        : ['TS_LATEST', 'ATTRIBUTE'];
  return map('参数（键为参数名）', {
    ...obj('参数', {
      refEntityKey: obj('引用键', {
        key: text('键名', true),
        type: choices('键类型', types),
        scope: { ...choices('属性范围', scopes), visible: (v) => v.type === 'ATTRIBUTE' },
      }),
      ...(!fixed
        ? {
            refEntityId: entity,
            refDynamicSourceConfiguration: ['SIMPLE', 'SCRIPT'].includes(type)
              ? { ...dynamic, fields: { ...dynamic.fields, type: choices('来源类型', ['CURRENT_OWNER']) } }
              : dynamic,
          }
        : {}),
      ...(type !== 'ENTITY_AGGREGATION'
        ? { defaultValue: text('默认值（相关实体聚合必填）', type === 'RELATED_ENTITIES_AGGREGATION') }
        : {}),
      ...(type === 'SCRIPT' ? { limit: num('滚动数据最大点数', 1), timeWindow: num('滚动时间窗（毫秒）', 1) } : {}),
    }),
    default: {
      refEntityKey: { key: '', type: 'TS_LATEST' },
      ...(type === 'RELATED_ENTITIES_AGGREGATION' ? { defaultValue: '0' } : {}),
    },
  });
}
const threshold = (label: string, numeric = false): FieldSchema =>
  obj(label, {
    staticValue: {
      label: '静态值（与动态参数二选一，移除另一项）',
      kind: numeric ? 'number' : 'scalar',
      ...(numeric ? { integer: true, min: 1, max: 2147483647 } : {}),
    },
    dynamicValueArgument: text('动态参数名'),
  });
export const predicateOperations = (type: string) =>
  type === 'COMPLEX'
    ? ['AND', 'OR']
    : type === 'BOOLEAN'
      ? ['EQUAL', 'NOT_EQUAL']
      : type === 'NUMERIC'
        ? ['EQUAL', 'NOT_EQUAL', 'GREATER', 'LESS', 'GREATER_OR_EQUAL', 'LESS_OR_EQUAL']
        : ['EQUAL', 'NOT_EQUAL', 'STARTS_WITH', 'ENDS_WITH', 'CONTAINS', 'NOT_CONTAINS', 'IN', 'NOT_IN'];
const predicate: FieldSchema = obj('谓词', {});
predicate.default = { type: 'NUMERIC', operation: 'GREATER_OR_EQUAL', value: { staticValue: 0 } };
predicate.fields = {
  type: {
    ...choices('谓词类型', ['STRING', 'NUMERIC', 'BOOLEAN', 'COMPLEX', 'NO_DATA']),
    onChange: (v, next) => {
      v.operation = predicateOperations(next)[0];
      if (next === 'NO_DATA') {
        v.unit ||= 'SECONDS';
        v.duration ||= { staticValue: 60 };
      } else if (next === 'COMPLEX') v.predicates ||= [];
      else v.value = { staticValue: next === 'BOOLEAN' ? false : next === 'STRING' ? '' : 0 };
    },
  },
  operation: {
    label: '运算',
    required: true,
    optionsFor: (v) => predicateOperations(v.type),
    visible: (v) => v.type !== 'NO_DATA',
  },
  value: { ...threshold('阈值'), visible: (v) => !['NO_DATA', 'COMPLEX'].includes(v.type) },
  ignoreCase: { ...bool('忽略大小写'), visible: (v) => v.type === 'STRING' },
  unit: { ...choices('时间单位', ['SECONDS', 'MINUTES', 'HOURS', 'DAYS']), visible: (v) => v.type === 'NO_DATA' },
  duration: { ...threshold('无数据持续时间', true), visible: (v) => v.type === 'NO_DATA' },
  predicates: { ...list('子谓词', predicate, true), visible: (v) => v.type === 'COMPLEX' },
};
const alarmExpression = obj('条件表达式', {
  type: choices('表达式类型', ['SIMPLE', 'TBEL']),
  expression: { ...text('TBEL 脚本', true), visible: (v) => v.type === 'TBEL' },
  operation: { ...choices('逻辑', ['AND', 'OR']), visible: (v) => v.type === 'SIMPLE' },
  filters: {
    ...list(
      '参数过滤器',
      {
        ...obj('过滤器', {
          argument: text('参数名', true),
          valueType: choices('数据类型', ['STRING', 'NUMERIC', 'BOOLEAN', 'DATE_TIME']),
          operation: choices('逻辑', ['AND', 'OR']),
          predicates: list('谓词', predicate, true),
        }),
        default: { argument: '', valueType: 'NUMERIC', operation: 'AND', predicates: [] },
      },
      true,
    ),
    visible: (v) => v.type === 'SIMPLE',
  },
});
const timeFields: Schema = {
  startsOn: { label: '开始时间', kind: 'time', required: true },
  endsOn: { label: '结束时间（00:00 表示午夜终点）', kind: 'time', required: true },
};
const schedule = obj(
  '生效时间（静态与动态二选一）',
  {
    dynamicValueArgument: text('动态时间参数'),
    staticValue: obj(
      '静态时间',
      {
        type: choices('时间模式', ['ANY_TIME', 'SPECIFIC_TIME', 'CUSTOM']),
        timezone: { ...text('IANA 时区', true), visible: (v) => v.type !== 'ANY_TIME' },
        daysOfWeek: {
          ...list('星期（1 周一至 7 周日）', { ...num('星期', 1, true), max: 7 }, true),
          visible: (v) => v.type === 'SPECIFIC_TIME',
        },
        startsOn: { ...timeFields.startsOn, visible: (v) => v.type === 'SPECIFIC_TIME' },
        endsOn: { ...timeFields.endsOn, visible: (v) => v.type === 'SPECIFIC_TIME' },
        items: {
          ...list(
            '每日时间',
            {
              ...obj('日期', { enabled: bool('启用'), dayOfWeek: { ...num('星期', 1, true), max: 7 }, ...timeFields }),
              default: { enabled: true, dayOfWeek: 1, startsOn: 0, endsOn: 0 },
            },
            true,
          ),
          visible: (v) => v.type === 'CUSTOM',
        },
      },
      false,
    ),
  },
  false,
);
const alarmRule = obj('报警条件', {
  condition: obj('条件', {
    type: choices('触发方式', ['SIMPLE', 'DURATION', 'REPEATING']),
    expression: alarmExpression,
    schedule,
    unit: {
      ...choices('持续时间单位', ['SECONDS', 'MINUTES', 'HOURS', 'DAYS']),
      visible: (v) => v.type === 'DURATION',
    },
    value: { ...threshold('持续时间', true), visible: (v) => v.type === 'DURATION' },
    count: { ...threshold('重复次数', true), visible: (v) => v.type === 'REPEATING' },
  }),
  alarmDetails: text('报警详情 TBEL 脚本'),
  dashboardId: obj('仪表盘', { entityType: choices('类型', ['DASHBOARD']), id: text('UUID', true) }, false),
});
alarmRule.default = {
  condition: {
    type: 'SIMPLE',
    expression: { type: 'SIMPLE', operation: 'AND', filters: [] },
    schedule: { staticValue: { type: 'ANY_TIME' } },
  },
};
export function calculatedSchema(type: string, configuration?: any): Schema {
  const schema: Schema = {};
  if (type !== 'GEOFENCING') schema.arguments = argumentsSchema(type);
  if (type !== 'ALARM') schema.output = outputSchema(type === 'SIMPLE', configuration?.output?.type);
  if (['SIMPLE', 'SCRIPT'].includes(type)) {
    schema.expression = text(type === 'SCRIPT' ? 'TBEL 脚本（函数体）' : '表达式', true);
    schema.useLatestTs = bool('使用最新参数时间戳');
  }
  if (type === 'PROPAGATION') {
    schema.relation = relation;
    schema.applyExpressionToResolvedArguments = bool('对解析后的参数应用表达式');
    schema.expression = { ...text('TBEL 表达式', true), visible: (v) => v.applyExpressionToResolvedArguments };
  }
  if (['ENTITY_AGGREGATION', 'RELATED_ENTITIES_AGGREGATION'].includes(type)) {
    schema.metrics = map('聚合指标（键为输出指标名）', {
      ...obj('指标', {
        function: choices('聚合函数', ['MIN', 'MAX', 'SUM', 'AVG', 'COUNT', 'COUNT_UNIQUE']),
        input: obj('输入', {
          type: choices('输入类型', type === 'ENTITY_AGGREGATION' ? ['key'] : ['key', 'function']),
          key: { ...text('参数名', true), visible: (v) => v.type === 'key' },
          function: { ...text('TBEL 函数体', true), visible: (v) => v.type === 'function' },
        }),
        filter: text('TBEL 过滤器'),
        defaultValue: { label: '默认值（整数）', kind: 'number', integer: true },
      }),
      default: { function: 'AVG', input: { type: 'key', key: '' } },
    });
  }
  if (type === 'RELATED_ENTITIES_AGGREGATION') {
    schema.relation = relation;
    schema.deduplicationIntervalInSec = num('去重间隔（秒）', 1, true);
    schema.scheduledUpdateInterval = num('定时更新间隔（秒）', 1, true);
    schema.useLatestTs = bool('使用最新时间戳');
  }
  if (type === 'ENTITY_AGGREGATION') {
    schema.interval = obj('聚合区间', {
      type: choices('区间类型', ['HOUR', 'DAY', 'WEEK', 'WEEK_SUN_SAT', 'MONTH', 'QUARTER', 'YEAR', 'CUSTOM']),
      tz: text('IANA 时区', true),
      offsetSec: num('偏移（秒）'),
      durationSec: { ...num('自定义时长（秒）', 1, true), visible: (v) => v.type === 'CUSTOM' },
    });
    schema.watermark = obj('水位延迟', { duration: num('允许迟到时间（秒）', 0, true) }, false);
    schema.produceIntermediateResult = bool('产生中间结果');
  }
  if (type === 'GEOFENCING') {
    schema.entityCoordinates = obj('实体坐标（最新遥测键）', {
      latitudeKeyName: text('纬度键名', true),
      longitudeKeyName: text('经度键名', true),
    });
    schema.zoneGroups = map('围栏组（键为组名）', {
      ...obj('围栏组', {
        perimeterKeyName: text('边界服务器属性键', true),
        reportStrategy: choices('上报策略', [
          'REPORT_TRANSITION_EVENTS_AND_PRESENCE_STATUS',
          'REPORT_TRANSITION_EVENTS_ONLY',
          'REPORT_PRESENCE_STATUS_ONLY',
        ]),
        refEntityId: entity,
        refDynamicSourceConfiguration: dynamic,
        createRelationsWithMatchedZones: bool('为匹配围栏创建关系'),
        relationType: { ...text('关系类型', true), visible: (v) => v.createRelationsWithMatchedZones },
        direction: { ...choices('关系方向', ['FROM', 'TO']), visible: (v) => v.createRelationsWithMatchedZones },
      }),
      default: {
        perimeterKeyName: '',
        reportStrategy: 'REPORT_TRANSITION_EVENTS_AND_PRESENCE_STATUS',
        createRelationsWithMatchedZones: false,
      },
    });
    schema.scheduledUpdateEnabled = bool('定时更新');
    schema.scheduledUpdateInterval = { ...num('更新间隔（秒）', 1, true), visible: (v) => v.scheduledUpdateEnabled };
  }
  if (type === 'ALARM') {
    schema.createRules = map('创建规则（键为 CRITICAL / MAJOR / MINOR / WARNING / INDETERMINATE）', alarmRule);
    schema.clearRule = { ...alarmRule, label: '清除规则', required: false };
    schema.propagate = bool('传播到相关实体');
    schema.propagateToOwner = bool('传播到所有者');
    schema.propagateToTenant = bool('传播到租户');
    schema.propagateRelationTypes = list('传播关系类型', text('关系类型', true));
  }
  return schema;
}
export function newCalculatedConfiguration(type: string): any {
  const c: any = { type, ...(type === 'ALARM' ? {} : { output: immediateOutput() }) };
  if (type !== 'GEOFENCING') c.arguments = {};
  if (['SIMPLE', 'SCRIPT'].includes(type)) {
    c.expression = '';
    c.useLatestTs = false;
    if (type === 'SIMPLE') c.output.name = '';
  }
  if (type === 'PROPAGATION') {
    c.relation = { direction: 'TO', relationType: 'Contains' };
    c.applyExpressionToResolvedArguments = false;
  }
  if (type === 'RELATED_ENTITIES_AGGREGATION') {
    c.relation = { direction: 'FROM', relationType: 'Contains' };
    c.metrics = {};
    c.deduplicationIntervalInSec = 10;
    c.scheduledUpdateInterval = 60;
    c.useLatestTs = false;
  }
  if (type === 'ENTITY_AGGREGATION') {
    c.metrics = {};
    c.interval = { type: 'HOUR', tz: 'Asia/Shanghai' };
    c.produceIntermediateResult = false;
  }
  if (type === 'GEOFENCING') {
    c.entityCoordinates = { latitudeKeyName: 'latitude', longitudeKeyName: 'longitude' };
    c.zoneGroups = {};
    c.scheduledUpdateEnabled = true;
    c.scheduledUpdateInterval = 60;
  }
  if (type === 'ALARM') {
    c.createRules = {};
    c.propagate = false;
    c.propagateToOwner = false;
    c.propagateToTenant = false;
  }
  return c;
}
/** Preserve extension fields; only remove mutually exclusive known branch fields. */
export function normalizeCalculated(value: any): any {
  const copy = JSON.parse(JSON.stringify(value));
  const field = (v: any, f: FieldSchema) => {
    if (!v || typeof v !== 'object') return;
    if (f.kind === 'object') walk(v, f.fields || {});
    if (f.kind === 'list' && Array.isArray(v)) v.forEach((item) => field(item, f.item!));
    if (f.kind === 'map') Object.values(v).forEach((item) => field(item, f.item!));
  };
  const walk = (v: any, schema: Schema) => {
    for (const [key, f] of Object.entries(schema)) {
      if (f.visible && !f.visible(v)) delete v[key];
      else if (v[key] !== undefined) field(v[key], f);
    }
  };
  walk(copy, calculatedSchema(copy.type, copy));
  return copy;
}
export function validateCalculated(type: string, value: any): string[] {
  const errors = validateSchema(value, calculatedSchema(type, value));
  if (![...fieldTypes, 'ALARM'].includes(type)) return ['当前版本不支持该计算字段类型'];
  const args = value.arguments || {};
  const names = Object.keys(args);
  if (type !== 'GEOFENCING' && !names.length) errors.push('至少配置一个参数');
  if (
    new Set(names.map((n) => n.toLowerCase())).size !== names.length ||
    names.some(
      (n) =>
        !/^[a-zA-Z_]+[a-zA-Z0-9_]*$/.test(n) ||
        n.length > 255 ||
        ['ctx', 'e', 'pi', ...(type === 'PROPAGATION' ? ['propagationctx'] : [])].includes(n.toLowerCase()),
    )
  )
    errors.push('参数名无效、重复或属于保留名称');
  for (const arg of Object.values(args) as any[]) {
    if (arg.refEntityId && arg.refDynamicSourceConfiguration) errors.push('固定与动态来源只能选一种');
    if (
      arg.refEntityKey?.type === 'TS_ROLLING' &&
      (type !== 'SCRIPT' ||
        !Number.isInteger(arg.limit) ||
        arg.limit < 1 ||
        !Number.isInteger(arg.timeWindow) ||
        arg.timeWindow < 1)
    )
      errors.push('滚动参数仅限脚本，需配置点数和时间窗');
    if (
      ['ENTITY_AGGREGATION', 'RELATED_ENTITIES_AGGREGATION'].includes(type) &&
      (arg.refEntityId || arg.refDynamicSourceConfiguration)
    )
      errors.push('聚合参数必须使用当前来源');
    if (
      type === 'PROPAGATION' &&
      !value.applyExpressionToResolvedArguments &&
      (arg.refEntityId || arg.refDynamicSourceConfiguration)
    )
      errors.push('直接传播仅支持当前实体参数');
    if (
      arg.refDynamicSourceConfiguration?.type === 'RELATION_PATH_QUERY' &&
      !arg.refDynamicSourceConfiguration.levels?.length
    )
      errors.push('动态关系路径不能为空');
  }
  if (
    type === 'PROPAGATION' &&
    value.applyExpressionToResolvedArguments &&
    !(Object.values(args) as any[]).some((a) => !a.refEntityId && !a.refDynamicSourceConfiguration)
  )
    errors.push('传播表达式至少需要一个当前实体参数');
  if (type.includes('AGGREGATION')) {
    if (!Object.keys(value.metrics || {}).length) errors.push('至少配置一个聚合指标');
    for (const m of Object.values(value.metrics || {}) as any[])
      if (m.input?.type === 'key' && !names.includes(m.input.key)) errors.push('聚合指标引用了不存在的参数');
    if (value.interval) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: value.interval.tz });
      } catch {
        errors.push('聚合时区无效');
      }
      if (value.interval.type === 'CUSTOM' && (value.interval.offsetSec || 0) >= value.interval.durationSec)
        errors.push('偏移必须小于区间长度');
    }
  }
  if (type === 'GEOFENCING') {
    if (
      !Object.keys(value.zoneGroups || {}).length ||
      Object.keys(value.zoneGroups).some((n) => ['latitude', 'longitude'].includes(n))
    )
      errors.push('围栏组不能为空且不能使用 latitude / longitude');
    for (const group of Object.values(value.zoneGroups || {}) as any[]) {
      if (group.refEntityId && group.refDynamicSourceConfiguration) errors.push('围栏组来源只能选一种');
      if (
        group.refDynamicSourceConfiguration?.type === 'RELATION_PATH_QUERY' &&
        !group.refDynamicSourceConfiguration.levels?.length
      )
        errors.push('围栏组关系路径不能为空');
    }
  }
  if (type === 'ALARM') {
    const rules = Object.entries(value.createRules || {});
    if (!rules.length) errors.push('至少配置一个创建规则');
    if (rules.some(([severity]) => !['CRITICAL', 'MAJOR', 'MINOR', 'WARNING', 'INDETERMINATE'].includes(severity)))
      errors.push('创建规则键必须为有效报警等级');
    const validValue = (v: any, numeric = false) => {
      const stat = v?.staticValue !== undefined && v?.staticValue !== null;
      const dyn = !!v?.dynamicValueArgument;
      if (stat === dyn) errors.push('阈值 / 时间的静态值与动态参数必须二选一');
      if (dyn && !names.includes(v.dynamicValueArgument)) errors.push('动态值引用了不存在的参数');
      if (numeric && stat && (!Number.isInteger(v.staticValue) || v.staticValue < 1 || v.staticValue > 2147483647))
        errors.push('持续时间 / 计数必须为正整数');
    };
    const validPredicate = (p: any, conditionType: string) => {
      if (p.type === 'NO_DATA') {
        if (conditionType !== 'SIMPLE') errors.push('无数据谓词只支持简单触发条件');
        validValue(p.duration, true);
        return;
      }
      if (!predicateOperations(p.type).includes(p.operation)) errors.push('谓词运算不支持此数据类型');
      if (p.type === 'COMPLEX') {
        if (!p.predicates?.length) errors.push('组合谓词不能为空');
        (p.predicates || []).forEach((item) => validPredicate(item, conditionType));
        return;
      }
      validValue(p.value);
      if (
        p.value?.staticValue !== undefined &&
        ['BOOLEAN', 'NUMERIC', 'STRING'].includes(p.type) &&
        typeof p.value.staticValue !== { BOOLEAN: 'boolean', NUMERIC: 'number', STRING: 'string' }[p.type]
      )
        errors.push('谓词静态值数据类型不匹配');
    };
    const validRule = (rule: any) => {
      const condition = rule.condition || {};
      const expression = condition.expression || {};
      if (condition.type === 'DURATION') validValue(condition.value, true);
      if (condition.type === 'REPEATING') validValue(condition.count, true);
      if (expression.type === 'SIMPLE') {
        if (!expression.filters?.length) errors.push('条件过滤器不能为空');
        (expression.filters || []).forEach((filter) => {
          if (!names.includes(filter.argument)) errors.push('条件引用了不存在的参数');
          if (!filter.predicates?.length) errors.push('参数过滤器至少需要一个谓词');
          (filter.predicates || []).forEach((p) => validPredicate(p, condition.type));
        });
      }
      if (condition.schedule) {
        validValue(condition.schedule);
        const staticSchedule = condition.schedule.staticValue;
        if (staticSchedule && staticSchedule.type !== 'ANY_TIME') {
          try {
            new Intl.DateTimeFormat('en', { timeZone: staticSchedule.timezone });
          } catch {
            errors.push('报警时间的时区无效');
          }
          const days =
            staticSchedule.type === 'CUSTOM'
              ? staticSchedule.items?.filter((item) => item.enabled)
              : (staticSchedule.daysOfWeek || []).map((day) => ({
                  dayOfWeek: day,
                  startsOn: staticSchedule.startsOn,
                  endsOn: staticSchedule.endsOn,
                }));
          if (!days?.length || new Set(days.map((item) => item.dayOfWeek)).size !== days.length)
            errors.push('报警生效星期不能为空或重复');
          for (const day of days || [])
            if (
              !Number.isInteger(day.dayOfWeek) ||
              day.dayOfWeek < 1 ||
              day.dayOfWeek > 7 ||
              ['startsOn', 'endsOn'].some((k) => !Number.isInteger(day[k]) || day[k] < 0 || day[k] > 86400000)
            )
              errors.push('报警时间范围无效');
        }
      }
    };
    rules.forEach(([, rule]) => validRule(rule));
    if (value.clearRule) validRule(value.clearRule);
  }
  return [...new Set(errors)];
}
export function calculatedScripts(configuration: any): { label: string; expression: string }[] {
  if (!configuration) return [];
  const result: { label: string; expression: string }[] = [];
  const add = (label: string, expression: any) => {
    if (typeof expression === 'string' && expression.trim()) result.push({ label, expression });
  };
  if (
    configuration.type === 'SCRIPT' ||
    (configuration.type === 'PROPAGATION' && configuration.applyExpressionToResolvedArguments)
  )
    add('计算脚本', configuration.expression);
  for (const [name, metric] of Object.entries(configuration.metrics || {}) as [string, any][]) {
    if (metric.input?.type === 'function') add(`${name}：输入函数`, metric.input.function);
    add(`${name}：过滤器`, metric.filter);
  }
  for (const [name, rule] of Object.entries({
    ...(configuration.createRules || {}),
    ...(configuration.clearRule ? { clear: configuration.clearRule } : {}),
  }) as [string, any][]) {
    if (rule.condition?.expression?.type === 'TBEL') add(`${name}：条件`, rule.condition.expression.expression);
    add(`${name}：报警详情`, rule.alarmDetails);
  }
  return result;
}
