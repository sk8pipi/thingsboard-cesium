import type { Schema, FieldSchema } from './schema';
const text = (label: string, required = false): FieldSchema => ({ label, required });
const secret = (label: string, required = false): FieldSchema => ({ label, kind: 'secret', required });
const select = (label: string, options: string[]): FieldSchema => ({ label, options, required: true });
const map = (label: string): FieldSchema => ({ label, kind: 'map', item: text('值') });
export function inferredSchema(value: any): Schema {
  return Object.fromEntries(
    Object.entries(value || {}).map(([key, v]) => {
      let field: FieldSchema = { label: key };
      if (/password|secret|token|privateKey|sasKey/i.test(key)) {
        field.kind = 'secret';
        field.multiline = /privateKey/i.test(key);
      } else if (typeof v === 'boolean') field.kind = 'boolean';
      else if (typeof v === 'number') field.kind = 'number';
      else if (Array.isArray(v))
        field = {
          ...field,
          kind: 'list',
          item:
            v[0] && typeof v[0] === 'object'
              ? { label: '项', kind: 'object', fields: inferredSchema(v[0]), default: v[0] }
              : { label: '项', kind: typeof v[0] === 'number' ? 'number' : 'scalar' },
        };
      else if (v && typeof v === 'object') field = { ...field, kind: 'object', fields: inferredSchema(v) };
      return [key, field];
    }),
  );
}
const aws: Schema = {
  accessKeyId: secret('Access Key ID', true),
  secretAccessKey: secret('Secret Access Key', true),
  region: text('区域', true),
};
export function completeNodeSchema(clazz: string, value: any): Schema {
  const name = clazz.split('.').pop();
  const schemas: Record<string, Schema> = {
    TbSlackNode: {
      useSystemSettings: { label: '使用系统 Slack 配置', kind: 'boolean' },
      botToken: { ...secret('Bot Token', true), visible: (v) => !v.useSystemSettings },
      messageTemplate: text('消息模板', true),
      conversationType: select('会话类型', ['DIRECT', 'PUBLIC_CHANNEL', 'PRIVATE_CHANNEL']),
      conversation: {
        label: '会话',
        kind: 'object',
        required: true,
        fields: {
          type: select('类型', ['DIRECT', 'PUBLIC_CHANNEL', 'PRIVATE_CHANNEL']),
          id: text('ID', true),
          name: text('名称', true),
          wholeName: text('完整名称'),
          email: text('邮箱'),
        },
      },
    },
    TbSqsNode: {
      ...aws,
      queueType: select('队列类型', ['STANDARD', 'FIFO']),
      queueUrlPattern: text('队列 URL 模板', true),
      delaySeconds: {
        label: '延迟（秒）',
        kind: 'number',
        min: 0,
        max: 900,
        integer: true,
        visible: (v) => v.queueType === 'STANDARD',
      },
      messageAttributes: map('消息属性'),
    },
    TbSnsNode: { ...aws, topicArnPattern: text('Topic ARN 模板', true) },
    TbAwsLambdaNode: {
      accessKey: secret('Access Key', true),
      secretKey: secret('Secret Key', true),
      region: text('区域', true),
      functionName: text('函数名称', true),
      qualifier: text('版本/别名'),
      connectionTimeout: { label: '连接超时（秒）', kind: 'number', min: 0 },
      requestTimeout: { label: '请求超时（秒）', kind: 'number', min: 0 },
      tellFailureIfFuncThrowsExc: { label: '函数异常路由到 Failure', kind: 'boolean' },
    },
    TbAzureIotHubNode: {
      host: text('IoT Hub 主机', true),
      clientId: text('设备 ID', true),
      topicPattern: text('Topic 模板', true),
      credentials: {
        label: 'Azure 凭证',
        kind: 'object',
        required: true,
        fields: {
          type: select('类型', ['SAS', 'CERT_PEM']),
          sasKey: { ...secret('SAS Key', true), visible: (v) => v.type === 'SAS' },
          cert: { ...text('客户端 PEM 证书', true), visible: (v) => v.type === 'CERT_PEM' },
          privateKey: { ...secret('PEM 私钥', true), multiline: true, visible: (v) => v.type === 'CERT_PEM' },
          caCert: text('CA 证书'),
          password: secret('私钥密码'),
        },
      },
    },
    TbMsgPushToCloudNode: { scope: select('属性范围', ['CLIENT_SCOPE', 'SHARED_SCOPE', 'SERVER_SCOPE']) },
    TbCalculatedFieldsNode: {},
  };
  return { ...inferredSchema(value), ...(schemas[name || ''] || {}) };
}
export const structuredNodes = new Set([
  'TbSlackNode',
  'TbSqsNode',
  'TbSnsNode',
  'TbAwsLambdaNode',
  'TbAzureIotHubNode',
  'TbMsgPushToCloudNode',
  'TbCalculatedFieldsNode',
]);
