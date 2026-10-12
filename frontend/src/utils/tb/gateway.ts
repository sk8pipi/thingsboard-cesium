import { gatewayDefaults } from './gatewayDefaults';
import { cloneDraft } from './ruleGraph';
import { camelCase } from 'lodash-es';
export const connectorTypes = [
  'mqtt',
  'modbus',
  'grpc',
  'opcua',
  'ble',
  'request',
  'can',
  'bacnet',
  'odbc',
  'rest',
  'snmp',
  'ftp',
  'socket',
  'xmpp',
  'ocpp',
  'custom',
  'knx',
];
export function connectorDefault(type: string, version: string) {
  const variants = (gatewayDefaults as any)[type];
  if (!variants) return {};
  const threshold = Object.keys(variants).find((k) => k !== 'legacy')!;
  return cloneDraft(variants[compareVersion(version, threshold) >= 0 ? threshold : 'legacy'] || variants[threshold]);
}
export function compareVersion(a: string, b: string) {
  const aa = (a || '').split('.').map((v) => parseInt(v) || 0),
    bb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((aa[i] || 0) !== (bb[i] || 0)) return (aa[i] || 0) - (bb[i] || 0);
  return 0;
}
export function connectorNames(value: any): string[] {
  const names = typeof value === 'string' ? JSON.parse(value) : value || [];
  if (!Array.isArray(names) || names.some((v) => typeof v !== 'string')) throw new Error('连接器索引格式错误');
  return [...new Set(names)];
}
export function decodeGateway(value: string) {
  return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (c) => c.charCodeAt(0))));
}
export function encodeGateway(value: any) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
}
export function gatewayGeneralDefaults(host = 'localhost') {
  return {
    general_configuration: {
      host,
      port: 1883,
      remoteShell: false,
      remoteConfiguration: true,
      checkConnectorsConfigurationInSeconds: 60,
      statistics: {
        enable: true,
        enableCustom: false,
        statsSendPeriodInSeconds: 3600,
        customStatsSendPeriodInSeconds: 3600,
        commands: [],
      },
      maxPayloadSizeBytes: 8196,
      minPackSendDelayMS: 50,
      minPackSizeToSend: 500,
      handleDeviceRenaming: true,
      checkingDeviceActivity: {
        checkDeviceInactivity: false,
        inactivityTimeoutSeconds: 300,
        inactivityCheckPeriodSeconds: 10,
      },
      security: { type: 'accessToken', accessToken: '' },
      qos: 1,
      reportStrategy: { type: 'ON_RECEIVED' },
    },
    grpc_configuration: {
      enabled: false,
      serverPort: 9595,
      keepAliveTimeMs: 10000,
      keepAliveTimeoutMs: 5000,
      keepalivePermitWithoutCalls: true,
      maxPingsWithoutData: 0,
      minTimeBetweenPingsMs: 10000,
      minPingIntervalWithoutDataMs: 5000,
    },
    storage_configuration: {
      type: 'memory',
      read_records_count: 100,
      max_records_count: 100000,
      data_folder_path: './data/',
      max_file_count: 10,
      max_read_records_count: 10,
      max_records_per_file: 10000,
      data_file_path: './data/data.db',
      messages_ttl_check_in_hours: 1,
      messages_ttl_in_days: 7,
    },
    logs_configuration: {
      version: 1,
      disable_existing_loggers: false,
      formatters: {
        LogFormatter: { format: '%(asctime)s - |%(levelname)s| - %(message)s', datefmt: '%Y-%m-%d %H:%M:%S' },
      },
      handlers: {
        console: {
          class: 'logging.StreamHandler',
          level: 'INFO',
          formatter: 'LogFormatter',
          stream: 'ext://sys.stdout',
        },
      },
      loggers: {},
      root: { level: 'INFO', handlers: ['console'] },
    },
    RemoteLoggingLevel: 'INFO',
    mode: 'basic',
  };
}
export function validateGeneral(config: any) {
  const general = config.general_configuration,
    security = general?.security;
  if (!general?.host || !Number.isInteger(general.port) || general.port < 1 || general.port > 65535)
    throw new Error('主机与端口无效');
  if (['accessToken', 'tlsAccessToken'].includes(security?.type) && !security.accessToken)
    throw new Error('请输入接入 Token');
  if (
    security?.type === 'usernamePassword' &&
    ((!security.username && !security.clientId) || (security.password && !security.username))
  )
    throw new Error('MQTT认证须提供用户名或Client ID，密码须配用户名');
  if (!['accessToken', 'tlsAccessToken', 'usernamePassword'].includes(security?.type))
    throw new Error('认证类型未提供已核实的编辑契约，请使用既有配置');
  if (security.type === 'tlsAccessToken' && !security.caCert) throw new Error('TLS须提供CA证书');
  if (!['memory', 'file', 'sqlite'].includes(config.storage_configuration?.type)) throw new Error('存储类型无效');
  if (
    config.logs_configuration?.version !== 1 ||
    !config.logs_configuration.handlers ||
    !config.logs_configuration.root
  )
    throw new Error('日志应为 Python logging dict，须有version=1/handlers/root');
}
export function gatewayCredentials(original: any, security: any) {
  const result = cloneDraft(original);
  if (['accessToken', 'tlsAccessToken'].includes(security.type))
    return { ...result, credentialsType: 'ACCESS_TOKEN', credentialsId: security.accessToken, credentialsValue: '' };
  if (security.type === 'usernamePassword')
    return {
      ...result,
      credentialsType: 'MQTT_BASIC',
      credentialsId: '',
      credentialsValue: JSON.stringify({
        clientId: security.clientId,
        userName: security.username,
        password: security.password,
      }),
    };
  throw new Error('当前认证类型不支持凭证同步');
}
export function connectorFilename(name: string) {
  return camelCase(name) + '.json';
}
export function validateConnector(c: any, existing: string[] = [], original?: string, rows: any[] = []) {
  if (
    !c.name?.trim() ||
    c.name.length > 255 ||
    /[\u0000-\u001f,]/.test(c.name) ||
    [
      'active_connectors',
      'inactive_connectors',
      'general_configuration',
      'logs_configuration',
      'grpc_configuration',
      'storage_configuration',
      'RemoteLoggingLevel',
      'mode',
      'configuration',
      'configuration_drafts',
      'current_configuration',
      'Version',
      'currentVersion',
      'thingsboard',
      '__proto__',
      'constructor',
      'prototype',
    ].includes(c.name)
  )
    throw new Error('连接器名称无效或与系统属性冲突');
  if (c.name !== original && existing.includes(c.name)) throw new Error('连接器名称已存在');
  if (typeof c.configuration !== 'string' || !/^[^\\/\s]+\.json$/i.test(c.configuration) || c.configuration === '.json')
    throw new Error('配置文件名须为非空 JSON 文件名，不能包含路径或空白');
  if (rows.some((v) => v.name !== original && v.configuration === c.configuration))
    throw new Error('配置文件名已被其他连接器使用');
  if (
    !connectorTypes.includes(c.type) ||
    !c.configurationJson ||
    typeof c.configurationJson !== 'object' ||
    Array.isArray(c.configurationJson)
  )
    throw new Error('连接器类型或配置无效');
}

export function gatewayRecord(value: any): any {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value;
  if (parsed != null && (typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('连接器配置须为对象');
  return cloneDraft(parsed || {});
}
export function gatewayConnectorRows(
  protocol: string,
  shared: any,
  server: any,
  client: any,
  legacy: any,
  drafts: any,
) {
  if (protocol === 'legacy')
    return [
      ...(legacy.thingsboard?.connectors || []).map((c: any) => ({
        ...c,
        configurationJson: cloneDraft((legacy[c.type] || []).find((v: any) => v.name === c.name)?.config || {}),
        enabled: true,
      })),
      ...Object.entries(drafts).map(([name, value]: any) => ({
        ...cloneDraft(value.__vueLegacyDescriptor || {}),
        name,
        type: value.connector,
        configuration: value.__vueLegacyDescriptor?.configuration || connectorFilename(name),
        configurationJson: cloneDraft(value.config),
        enabled: false,
      })),
    ];
  return [
    ...connectorNames(shared.active_connectors).map((name) => ({
      ...gatewayRecord(client[name]),
      ...gatewayRecord(shared[name]),
      name,
      enabled: true,
    })),
    ...connectorNames(server.inactive_connectors).map((name) => ({
      ...gatewayRecord(server[name]),
      name,
      enabled: false,
    })),
  ];
}
export function changeLegacyConnector(legacy: any, drafts: any, c: any, enabled: boolean, old: string, remove = false) {
  const next = cloneDraft(legacy),
    pending = cloneDraft(drafts);
  const draft = pending[old] || {};
  const descriptor =
    (next.thingsboard?.connectors || []).find((v: any) => v.name === old) || draft.__vueLegacyDescriptor || {};
  const wrapper = (next[descriptor.type] || []).find((v: any) => v.name === old) || draft.__vueLegacyWrapper || {};
  for (const key of connectorTypes)
    if (Array.isArray(next[key])) next[key] = next[key].filter((v: any) => v.name !== old && v.name !== c.name);
  next.thingsboard.connectors = next.thingsboard.connectors.filter((v: any) => v.name !== old && v.name !== c.name);
  delete pending[old];
  delete pending[c.name];
  if (!remove) {
    if (enabled) {
      next.thingsboard.connectors.push({ ...descriptor, name: c.name, type: c.type, configuration: c.configuration });
      (next[c.type] ||= []).push({ ...wrapper, name: c.name, config: cloneDraft(c.configurationJson) });
    } else
      pending[c.name] = {
        ...draft,
        connector: c.type,
        config: cloneDraft(c.configurationJson),
        __vueLegacyDescriptor: {
          ...descriptor,
          name: c.name,
          type: c.type,
          configuration: c.configuration || descriptor.configuration,
        },
        __vueLegacyWrapper: { ...wrapper, name: c.name },
      };
  }
  return { legacy: next, drafts: pending };
}
