import type { Schema, FieldSchema } from './schema';
import { validateSchema } from './schema';
import { cloneDraft } from './ruleGraph';
const text = (label: string, required = false): FieldSchema => ({ label, required });
const secret = (label: string, required = false): FieldSchema => ({ label, kind: 'secret', required });
const number = (label: string, min = 0, max?: number): FieldSchema => ({
  label,
  kind: 'number',
  min,
  max,
  integer: true,
});
const mode = ['NO_SEC', 'PSK', 'RPK', 'X509'];
export const credentialTypes: Record<string, string[]> = {
  DEFAULT: ['ACCESS_TOKEN', 'MQTT_BASIC', 'X509_CERTIFICATE'],
  MQTT: ['ACCESS_TOKEN', 'MQTT_BASIC', 'X509_CERTIFICATE'],
  COAP: ['ACCESS_TOKEN', 'X509_CERTIFICATE'],
  LWM2M: ['LWM2M_CREDENTIALS'],
  SNMP: ['ACCESS_TOKEN'],
};
export function newCredentialDraft(type = 'ACCESS_TOKEN'): any {
  return {
    credentialsType: type,
    credentialsId: '',
    credentialsValue: '',
    mqtt: { clientId: '', userName: '', password: '' },
    lwm2m: {
      client: { securityConfigClientMode: 'NO_SEC', endpoint: '' },
      bootstrap: {
        bootstrapServer: { securityMode: 'NO_SEC' },
        lwm2mServer: { securityMode: 'NO_SEC' },
      },
    },
  };
}
export function credentialDraft(record: any) {
  const data = { ...newCredentialDraft(record.credentialsType), ...cloneDraft(record) };
  if (record.credentialsType === 'MQTT_BASIC') data.mqtt = JSON.parse(record.credentialsValue || '{}');
  if (record.credentialsType === 'LWM2M_CREDENTIALS') data.lwm2m = JSON.parse(record.credentialsValue || '{}');
  return data;
}
const bootstrap: Schema = {
  securityMode: { label: '安全模式', options: mode, required: true },
  clientPublicKeyOrId: {
    ...text('客户端标识/公钥（RPK/X509 为 Base64）', true),
    visible: (v) => v.securityMode !== 'NO_SEC',
  },
  clientSecretKey: {
    ...secret('客户端密钥（PSK 为 Hex，RPK/X509 为 Base64）', true),
    visible: (v) => v.securityMode !== 'NO_SEC',
  },
};
export const lwm2mCredentialSchema: Schema = {
  client: {
    label: '客户端',
    kind: 'object',
    required: true,
    fields: {
      securityConfigClientMode: { label: '安全模式', options: mode, required: true },
      endpoint: text('Endpoint', true),
      identity: { ...text('PSK Identity', true), visible: (v) => v.securityConfigClientMode === 'PSK' },
      key: {
        ...secret('PSK Hex 密钥 / RPK Base64 公钥', true),
        visible: (v) => ['PSK', 'RPK'].includes(v.securityConfigClientMode),
      },
      cert: { ...text('X509 Base64 证书'), visible: (v) => v.securityConfigClientMode === 'X509' },
    },
  },
  bootstrap: {
    label: 'Bootstrap',
    kind: 'object',
    fields: {
      bootstrapServer: { label: 'Bootstrap Server', kind: 'object', fields: bootstrap },
      lwm2mServer: { label: 'LwM2M Server', kind: 'object', fields: bootstrap },
    },
  },
};
export function serializeCredentials(draft: any, original: any = {}) {
  const data = {
    ...cloneDraft(original),
    credentialsType: draft.credentialsType,
    credentialsId: null,
    credentialsValue: null,
  };
  if (draft.credentialsType === 'ACCESS_TOKEN') {
    if (!draft.credentialsId?.trim()) throw new Error('Access Token 不能为空');
    data.credentialsId = draft.credentialsId;
  } else if (draft.credentialsType === 'MQTT_BASIC') {
    const v = draft.mqtt;
    if (!v.clientId?.trim() && !v.userName?.trim()) throw new Error('Client ID 和用户名至少填写一项');
    if (v.password && !v.userName?.trim()) throw new Error('使用密码时必须填写用户名');
    data.credentialsValue = JSON.stringify(v);
  } else if (draft.credentialsType === 'X509_CERTIFICATE') {
    if (!draft.credentialsValue?.trim()) throw new Error('请填写 X.509 PEM 证书');
    data.credentialsValue = draft.credentialsValue;
  } else if (draft.credentialsType === 'LWM2M_CREDENTIALS') {
    const errors = validateSchema(draft.lwm2m, lwm2mCredentialSchema);
    if (errors.length) throw new Error(errors[0]);
    const v = cloneDraft(draft.lwm2m);
    function psk(identity: string, key: string) {
      if (!identity?.trim() || identity.toUpperCase() === 'NO_SEC') throw new Error('PSK 标识无效');
      if (!/^(?:[a-fA-F0-9]{32}){1,4}$/.test(key)) throw new Error('PSK 密钥须为 32 的倍数且最多 128 位 Hex 字符');
    }
    if (v.client.securityConfigClientMode === 'PSK') psk(v.client.identity, v.client.key);
    for (const server of Object.values(v.bootstrap || {}) as any[]) {
      if (server?.securityMode === 'PSK') psk(server.clientPublicKeyOrId, server.clientSecretKey);
      if (server?.securityMode === 'NO_SEC') {
        delete server.clientPublicKeyOrId;
        delete server.clientSecretKey;
      }
    }
    if (v.client.securityConfigClientMode !== 'PSK') delete v.client.identity;
    if (!['PSK', 'RPK'].includes(v.client.securityConfigClientMode)) delete v.client.key;
    if (v.client.securityConfigClientMode !== 'X509') delete v.client.cert;
    data.credentialsValue = JSON.stringify(v);
  } else throw new Error('凭证类型不受支持');
  return data;
}
export function randomDeviceSecret(length = 20) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'[b % 62]).join('');
}
export function deviceTransportDefault(type: string) {
  if (type === 'SNMP') return { type, host: 'localhost', port: 161, protocolVersion: 'V2C', community: 'public' };
  if (['COAP', 'LWM2M'].includes(type)) return { type, powerMode: null };
  return { type };
}
export function deviceTransportSchema(type: string): Schema {
  if (type === 'SNMP')
    return {
      host: text('主机', true),
      port: { ...number('端口', 1, 65535), required: true },
      protocolVersion: { label: '版本', options: ['V1', 'V2C', 'V3'], required: true },
      community: { ...secret('Community', true), visible: (v) => v.protocolVersion !== 'V3' },
      ...Object.fromEntries(
        Object.entries({
          username: text('用户名', true),
          securityName: text('Security Name', true),
          contextName: text('Context Name'),
          authenticationProtocol: {
            label: '认证算法',
            required: true,
            options: ['MD5', 'SHA_1', 'SHA_224', 'SHA_256', 'SHA_384', 'SHA_512'],
          },
          authenticationPassphrase: secret('认证口令', true),
          privacyProtocol: { label: '隐私算法', required: true, options: ['DES', 'AES_128', 'AES_192', 'AES_256'] },
          privacyPassphrase: secret('隐私口令', true),
          engineId: text('Engine ID'),
        }).map(([k, f]) => [k, { ...f, visible: (v) => v.protocolVersion === 'V3' }]),
      ),
    };
  if (['COAP', 'LWM2M'].includes(type))
    return {
      powerMode: { label: '功耗模式（移除则继承设备配置）', options: ['DRX', 'EDRX', 'PSM'] },
      edrxCycle: { ...number('eDRX 周期（毫秒）'), visible: (v) => v.powerMode === 'EDRX' },
      pagingTransmissionWindow: { ...number('寻呼窗口（毫秒）'), visible: (v) => v.powerMode === 'EDRX' },
      psmActivityTimer: { ...number('PSM 活动时间（毫秒）'), visible: (v) => v.powerMode === 'PSM' },
    };
  return {};
}
export function mergeDeviceDraft(original: any, fields: any, transport: any) {
  return {
    ...cloneDraft(original),
    ...fields,
    additionalInfo: { ...cloneDraft(original.additionalInfo || {}), ...fields.additionalInfo },
    deviceData: {
      ...cloneDraft(original.deviceData || {}),
      configuration: original.deviceData?.configuration || { type: 'DEFAULT' },
      transportConfiguration: cloneDraft(transport),
    },
  };
}
export const isVideoProfile = (profile: any) =>
  profile?.profileData?.systemType === 'MONITOR' || profile?.systemType === 'MONITOR' || profile?.name === 'camera';
export function rpcRequest(values: any, now = Date.now()) {
  if (!values.method?.trim()) throw new Error('请输入 RPC 命令');
  const data: any = {
    method: values.method.trim(),
    params: JSON.parse(values.params || '{}'),
    timeout: values.timeout,
    persistent: !!values.persistent,
  };
  if (values.retries != null) data.retries = values.retries;
  if (values.expirationTime != null) {
    if (values.expirationTime <= now) throw new Error('过期时间须晚于当前时间');
    data.expirationTime = values.expirationTime;
  }
  if (values.additionalInfo) {
    data.additionalInfo = JSON.parse(values.additionalInfo);
    if (!data.additionalInfo || Array.isArray(data.additionalInfo) || typeof data.additionalInfo !== 'object')
      throw new Error('附加信息须为 JSON 对象');
  }
  return data;
}
