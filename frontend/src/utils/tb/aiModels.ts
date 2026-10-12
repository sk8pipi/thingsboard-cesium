import type { Schema } from './schema';
import { cloneDraft } from './ruleGraph';
export const aiProviderFields: Record<string, string[]> = {
  OPENAI: ['baseUrl', 'apiKey'],
  AZURE_OPENAI: ['apiKey', 'endpoint', 'serviceVersion'],
  GOOGLE_AI_GEMINI: ['apiKey'],
  GOOGLE_VERTEX_AI_GEMINI: ['projectId', 'location', 'serviceAccountKey', 'fileName'],
  MISTRAL_AI: ['apiKey'],
  ANTHROPIC: ['apiKey'],
  AMAZON_BEDROCK: ['region', 'accessKeyId', 'secretAccessKey'],
  GITHUB_MODELS: ['personalAccessToken'],
  OLLAMA: ['baseUrl'],
};
const modelFields: Record<string, string[]> = {
  OPENAI: ['temperature', 'topP', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  AZURE_OPENAI: ['temperature', 'topP', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  GOOGLE_AI_GEMINI: ['temperature', 'topP', 'topK', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  GOOGLE_VERTEX_AI_GEMINI: ['temperature', 'topP', 'topK', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  MISTRAL_AI: ['temperature', 'topP', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  ANTHROPIC: ['temperature', 'topP', 'topK', 'maxOutputTokens'],
  AMAZON_BEDROCK: ['temperature', 'topP', 'maxOutputTokens'],
  GITHUB_MODELS: ['temperature', 'topP', 'frequencyPenalty', 'presencePenalty', 'maxOutputTokens'],
  OLLAMA: ['temperature', 'topP', 'topK', 'maxOutputTokens', 'contextLength'],
};
export function changeAiProvider(configuration: any, provider: string, previous?: string) {
  if (provider === previous) return;
  const fields = new Set(Object.values(aiProviderFields).flat());
  for (const key of fields) delete configuration.providerConfig[key];
  delete configuration.providerConfig.auth;
  for (const key of new Set(Object.values(modelFields).flat())) delete configuration[key];
  configuration.modelId = '';
  if (provider === 'OPENAI') configuration.providerConfig.baseUrl = 'https://api.openai.com/v1';
  if (provider === 'OLLAMA') configuration.providerConfig.auth = { type: 'NONE' };
}
export function aiModelSchema(value: any): Schema {
  const c = value.configuration,
    provider = c?.provider;
  const p: Schema = Object.fromEntries(
    (aiProviderFields[provider] || []).map((key) => [
      key,
      {
        label: key,
        required:
          key !== 'serviceVersion' &&
          !(key === 'apiKey' && provider === 'OPENAI' && c.providerConfig?.baseUrl !== 'https://api.openai.com/v1'),
        kind: ['apiKey', 'personalAccessToken', 'secretAccessKey', 'serviceAccountKey'].includes(key)
          ? 'secret'
          : 'text',
        multiline: key === 'serviceAccountKey',
      },
    ]),
  );
  if (provider === 'OLLAMA')
    p.auth = {
      label: '认证',
      kind: 'object',
      required: true,
      fields: {
        type: { label: '认证类型', options: ['NONE', 'BASIC', 'TOKEN'], required: true },
        username: { label: '用户名', required: true, visible: (a) => a.type === 'BASIC' },
        password: { label: '密码', kind: 'secret', required: true, visible: (a) => a.type === 'BASIC' },
        token: { label: 'Token', kind: 'secret', required: true, visible: (a) => a.type === 'TOKEN' },
      },
    };
  const params: Schema = Object.fromEntries(
    (modelFields[provider] || []).map((key) => [
      key,
      {
        label: key,
        kind: 'number',
        min: key === 'topP' ? 0.1 : ['presencePenalty', 'frequencyPenalty'].includes(key) ? undefined : 0,
        max: key === 'topP' ? 1 : undefined,
        integer: ['topK', 'maxOutputTokens', 'contextLength'].includes(key),
      },
    ]),
  );
  return {
    name: { label: '名称', required: true },
    modelType: { label: '模型类型', options: ['CHAT'], required: true },
    configuration: {
      label: '模型配置',
      kind: 'object',
      required: true,
      fields: {
        provider: {
          label: '提供商',
          options: Object.keys(aiProviderFields),
          required: true,
          onChange: changeAiProvider,
        },
        providerConfig: { label: '提供商认证与连接', kind: 'object', required: true, fields: p },
        modelId: { label: '模型 ID / Azure 部署名', required: true },
        ...params,
      },
    },
  };
}
export function aiChatRequest(value: any, prompt: string) {
  if (!prompt.trim()) throw new Error('请输入测试提示词');
  return {
    userMessage: { contents: [{ contentType: 'TEXT', text: prompt }] },
    chatModelConfig: {
      ...cloneDraft(value.configuration),
      modelType: value.modelType,
      maxRetries: 0,
      timeoutSeconds: 20,
    },
  };
}
