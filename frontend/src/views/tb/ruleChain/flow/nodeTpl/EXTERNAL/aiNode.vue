<template>
  <div>
    <p>AI 模型</p
    ><Select
      :value="value.modelId?.id"
      :options="models"
      style="width: 100%"
      show-search
      :filter-option="false"
      @search="loadModels"
      @change="selectModel(String($event))"
    />
    <SchemaFields :value="value" :schema="schema" />
    <p>资源附件</p
    ><Select
      v-model:value="value.resourceIds"
      mode="multiple"
      :options="resources"
      show-search
      :filter-option="false"
      @search="loadResources"
      style="width: 100%"
    />
    <Input.TextArea
      v-if="value.responseFormat?.type === 'JSON_SCHEMA'"
      v-model:value="schemaText"
      :rows="6"
      class="my-3"
      placeholder="JSON Schema 对象"
    />
    <Alert v-if="error" :message="error" type="error" />
  </div>
</template>
<script lang="ts">
  import { defineComponent } from 'vue';
  export default defineComponent({ name: 'ai-node' });
</script>
<script setup lang="ts">
  import { ref, watch, computed, onBeforeUnmount } from 'vue';
  import { Select, Input, Alert } from 'ant-design-vue';
  import { defHttp } from '/@/utils/http/axios';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  const props = defineProps<{ configuration: any; ruleChainId?: string }>();
  const value = ref<any>({}),
    models = ref<any[]>([]),
    resources = ref<any[]>([]),
    provider = ref(''),
    schemaText = ref('{}'),
    error = ref('');
  let generation = 0,
    modelSearch = 0,
    resourceSearch = 0;
  const textOnly = computed(() => ['AMAZON_BEDROCK', 'ANTHROPIC', 'GITHUB_MODELS'].includes(provider.value));
  const schema = computed<Schema>(() => ({
    systemPrompt: { label: '系统提示词' },
    userPrompt: { label: '用户提示词', required: true },
    responseFormat: {
      label: '响应格式',
      kind: 'object',
      required: true,
      fields: {
        type: { label: '类型', options: textOnly.value ? ['TEXT'] : ['TEXT', 'JSON', 'JSON_SCHEMA'], required: true },
      },
    },
    timeoutSeconds: { label: '超时（秒）', kind: 'number', min: 1, max: 600, integer: true, required: true },
    forceAck: { label: '确认消息', kind: 'boolean' },
  }));
  async function loadModels(textSearch = '') {
    const current = generation,
      ticket = ++modelSearch;
    try {
      const page: any = await defHttp.get({ url: '/api/ai/model', params: { page: 0, pageSize: 50, textSearch } });
      if (current === generation && ticket === modelSearch)
        models.value = page.data.map((m) => ({ value: m.id.id, label: m.name }));
    } catch {
      if (current === generation) error.value = 'AI 模型目录加载失败';
    }
  }
  async function loadResources(textSearch = '') {
    const current = generation,
      ticket = ++resourceSearch;
    try {
      const page: any = await defHttp.get({
        url: '/api/resource',
        params: { page: 0, pageSize: 50, textSearch, resourceType: 'GENERAL' },
      });
      if (current === generation && ticket === resourceSearch)
        resources.value = page.data.map((r) => ({ value: r.id.id, label: r.title }));
    } catch {
      if (current === generation) error.value = '资源目录加载失败';
    }
  }
  async function selectModel(id: string) {
    value.value.modelId = { entityType: 'AI_MODEL', id };
    const current = generation;
    provider.value = '';
    try {
      const model: any = await defHttp.get({ url: `/api/ai/model/${id}` });
      if (current !== generation || value.value.modelId?.id !== id) return;
      provider.value = model.configuration.provider;
      if (textOnly.value) value.value.responseFormat.type = 'TEXT';
      if (!models.value.some((m) => m.value === id)) models.value.push({ value: id, label: model.name });
    } catch {
      if (current === generation) error.value = '模型读取失败';
    }
  }
  watch(
    () => props.configuration,
    (data) => {
      generation++;
      value.value = {
        timeoutSeconds: 60,
        forceAck: true,
        responseFormat: { type: 'JSON' },
        resourceIds: [],
        ...cloneDraft(data),
      };
      error.value = '';
      schemaText.value = JSON.stringify(value.value.responseFormat?.schema || {}, null, 2);
      resources.value = (value.value.resourceIds || []).map((id) => ({ value: id, label: id }));
      loadModels();
      loadResources();
      if (value.value.modelId?.id) selectModel(value.value.modelId.id);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => generation++);
  async function getConfiguration() {
    const errors = validateSchema(value.value, schema.value);
    if (!value.value.modelId?.id) errors.push('请选择 AI 模型');
    if (value.value.userPrompt?.length > 500000 || value.value.systemPrompt?.length > 500000)
      errors.push('提示词最多 500000 字符');
    if (errors.length) throw new Error(errors[0]);
    const result = cloneDraft(value.value);
    if (!result.systemPrompt?.trim()) delete result.systemPrompt;
    if (result.responseFormat.type === 'JSON_SCHEMA') {
      const json = JSON.parse(schemaText.value);
      if (!json || Array.isArray(json) || typeof json !== 'object') throw new Error('JSON Schema 须为对象');
      result.responseFormat.schema = json;
    } else delete result.responseFormat.schema;
    return result;
  }
  defineExpose({ getConfiguration });
</script>
