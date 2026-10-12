import { validateSchema, type FieldSchema, type Schema } from './schema';
const number = (label: string, min = 0, required = false): FieldSchema => ({
  label,
  kind: 'number',
  integer: true,
  min,
  required,
});
const text = (label: string, required = false): FieldSchema => ({ label, required });
export const snmpDefault = () => ({ type: 'SNMP', timeoutMs: 500, retries: 0, communicationConfigs: [] });
export const snmpSchema: Schema = {
  timeoutMs: number('超时（毫秒）', 0, true),
  retries: number('重试次数', 0, true),
  communicationConfigs: {
    label: '通信配置',
    kind: 'list',
    required: true,
    item: {
      label: '通信组',
      kind: 'object',
      default: { spec: 'TELEMETRY_QUERYING', queryingFrequencyMs: 5000, mappings: [] },
      fields: {
        spec: {
          label: '操作',
          required: true,
          options: [
            'TELEMETRY_QUERYING',
            'CLIENT_ATTRIBUTES_QUERYING',
            'SHARED_ATTRIBUTES_SETTING',
            'TO_DEVICE_RPC_REQUEST',
            'TO_SERVER_RPC_REQUEST',
          ],
        },
        queryingFrequencyMs: {
          ...number('查询频率（毫秒）', 1, true),
          visible: (v) => ['TELEMETRY_QUERYING', 'CLIENT_ATTRIBUTES_QUERYING'].includes(v.spec),
        },
        mappings: {
          label: 'OID 映射',
          kind: 'list',
          required: true,
          item: {
            label: '映射',
            kind: 'object',
            default: { oid: '', key: '', dataType: 'STRING' },
            fields: {
              oid: { label: 'OID', required: true, pattern: '^\\.?([0-2])((\\.0)|(\\.[1-9][0-9]*))*$' },
              key: text('ThingsBoard 键名', true),
              dataType: { label: '数据类型', required: true, options: ['STRING', 'LONG', 'DOUBLE', 'BOOLEAN', 'JSON'] },
            },
          },
        },
      },
    },
  },
};
export const lwm2mDefault = () => ({
  type: 'LWM2M',
  bootstrapServerUpdateEnable: false,
  bootstrap: [],
  observeAttr: {
    keyName: {},
    observe: [],
    attribute: [],
    telemetry: [],
    attributeLwm2m: {},
    initAttrTelAsObsStrategy: false,
    observeStrategy: 'SINGLE',
  },
  clientLwM2mSettings: {
    clientOnlyObserveAfterConnect: 1,
    useObject19ForOtaInfo: false,
    fwUpdateStrategy: 1,
    swUpdateStrategy: 1,
    powerMode: 'DRX',
    defaultObjectIDVer: '1.0',
  },
});
const pathItem: FieldSchema = { label: '对象 / 实例 / 资源路径（保留版本）', required: true };
const attrs: Schema = {
  pmin: number('最小周期'),
  pmax: number('最大周期'),
  gt: { label: '大于阈值', kind: 'number' },
  lt: { label: '小于阈值', kind: 'number' },
  st: { label: '变化步长', kind: 'number', min: 0 },
  dim: number('维度'),
  ssid: number('服务器短 ID'),
  uri: text('URI'),
  ver: text('对象版本'),
  lwm2m: text('LwM2M 版本'),
  epmin: number('最小评估周期'),
  epmax: number('最大评估周期'),
};
export const lwm2mSchema: Schema = {
  clientLwM2mSettings: {
    label: '客户端设置',
    kind: 'object',
    required: true,
    fields: {
      clientOnlyObserveAfterConnect: { ...number('连接后 Observe 策略', 1, true), max: 2 },
      useObject19ForOtaInfo: { label: 'OTA 使用对象 19', kind: 'boolean' },
      fwUpdateStrategy: { ...number('固件更新策略（1 分片，2 URL，3 数据）', 1, true), max: 3 },
      swUpdateStrategy: { ...number('软件更新策略（1 分片，2 URL）', 1, true), max: 2 },
      fwUpdateResource: { label: '固件更新资源 URL', required: true, visible: (v) => v.fwUpdateStrategy === 2 },
      swUpdateResource: { label: '软件更新资源 URL', required: true, visible: (v) => v.swUpdateStrategy === 2 },
      powerMode: { label: '电源模式', options: ['DRX', 'PSM', 'E_DRX'], required: true },
      psmActivityTimer: { ...number('PSM 活动时长（毫秒）', 0, true), visible: (v) => v.powerMode === 'PSM' },
      edrxCycle: { ...number('eDRX 周期（毫秒）', 0, true), visible: (v) => v.powerMode === 'E_DRX' },
      pagingTransmissionWindow: { ...number('寻呼窗口（毫秒）', 0, true), visible: (v) => v.powerMode === 'E_DRX' },
      defaultObjectIDVer: { label: '默认对象版本', options: ['1.0', '1.1', '1.2'], required: true },
    },
  },
  observeAttr: {
    label: '资源映射与对象属性（键为路径）',
    kind: 'object',
    required: true,
    fields: {
      keyName: {
        label: '资源路径 → ThingsBoard 键名',
        kind: 'map',
        required: true,
        item: { label: '键名', required: true },
      },
      observe: { label: 'Observe 路径', kind: 'list', required: true, item: pathItem },
      attribute: { label: '属性路径', kind: 'list', required: true, item: pathItem },
      telemetry: { label: '遥测路径', kind: 'list', required: true, item: pathItem },
      attributeLwm2m: {
        label: '路径属性（对象 / 实例 / 资源）',
        kind: 'map',
        required: true,
        item: { label: '属性', kind: 'object', fields: attrs },
      },
      initAttrTelAsObsStrategy: { label: '初始属性与遥测使用 Observe 策略', kind: 'boolean' },
      observeStrategy: {
        label: 'Observe 策略',
        options: ['SINGLE', 'COMPOSITE_ALL', 'COMPOSITE_BY_OBJECT'],
        required: true,
      },
    },
  },
  bootstrapServerUpdateEnable: { label: '允许更新 Bootstrap 服务', kind: 'boolean' },
  bootstrap: {
    label: 'Bootstrap / LwM2M 服务器',
    kind: 'list',
    required: true,
    item: {
      label: '服务器',
      kind: 'object',
      default: {
        host: '',
        port: 5685,
        securityMode: 'NO_SEC',
        bootstrapServerIs: false,
        shortServerId: 123,
        clientHoldOffTime: 1,
        bootstrapServerAccountTimeout: 0,
        lifetime: 300,
        defaultMinPeriod: 1,
        notifIfDisabled: true,
        binding: 'U',
      },
      fields: {
        bootstrapServerIs: { label: 'Bootstrap 服务器', kind: 'boolean' },
        host: text('主机', true),
        port: { ...number('端口', 1, true), max: 65535 },
        securityMode: { label: '安全模式', required: true, options: ['NO_SEC', 'PSK', 'RPK', 'X509'] },
        serverPublicKey: {
          label: '服务器公钥 / 证书',
          required: true,
          visible: (v) => ['RPK', 'X509'].includes(v.securityMode),
        },
        serverCertificate: text('服务器证书'),
        shortServerId: { ...number('服务器短 ID', 1, true), max: 65534, visible: (v) => !v.bootstrapServerIs },
        clientHoldOffTime: number('客户端等待时间（秒）', 0, true),
        bootstrapServerAccountTimeout: number('Bootstrap 账号超时（秒）', 0, true),
        lifetime: number('生命周期（秒）', 0, true),
        defaultMinPeriod: number('最小周期（秒）', 0, true),
        notifIfDisabled: { label: '禁用时通知', kind: 'boolean' },
        binding: {
          label: '绑定模式',
          options: ['U', 'M', 'H', 'T', 'S', 'N', 'UQ', 'UQS', 'TQ', 'TQS', 'SQ'],
          required: true,
        },
      },
    },
  },
};
export function validateTransport(value: any) {
  if (!['DEFAULT', 'MQTT', 'COAP', 'LWM2M', 'SNMP'].includes(value.type)) return ['当前后端不支持该协议，不能保存'];
  const errors = validateSchema(value, value.type === 'SNMP' ? snmpSchema : value.type === 'LWM2M' ? lwm2mSchema : {});
  if (value.type === 'SNMP') {
    const groups = value.communicationConfigs || [];
    if (new Set(groups.map((g) => g.spec)).size !== groups.length) errors.push('SNMP 通信类型不能重复');
    for (const group of groups) if (!group.mappings?.length) errors.push('每个 SNMP 通信组至少需要一个 OID 映射');
  }
  if (value.type === 'LWM2M') {
    const servers = value.bootstrap || [];
    if (servers.filter((s) => s.bootstrapServerIs).length > 1) errors.push('最多配置一个 Bootstrap 服务器');
    const ids = servers.filter((s) => !s.bootstrapServerIs).map((s) => s.shortServerId);
    if (new Set(ids).size !== ids.length) errors.push('LwM2M 服务器短 ID 不能重复');
    const paths = Object.keys(value.observeAttr?.keyName || {});
    if (paths.some((p) => !/^\/?[0-9]+(?:_[0-9]+\.[0-9]+)?(?:\/[0-9]+){0,2}$/.test(p)))
      errors.push('LwM2M 路径格式无效，例如 /3/0/1 或 /3_1.0/0/1');
    for (const key of ['observe', 'attribute', 'telemetry'])
      if (new Set(value.observeAttr?.[key]).size !== value.observeAttr?.[key]?.length)
        errors.push(`${key}路径不能重复`);
  }
  return errors;
}
