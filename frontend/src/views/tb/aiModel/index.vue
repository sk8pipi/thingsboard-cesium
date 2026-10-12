<template>
  <ManagementTable
    title="AI 模型"
    :columns="columns"
    :list="aiModels"
    :get="getAiModel"
    :persist="saveAiModel"
    :destroy="deleteAiModel"
    :create="create"
    :schema="aiModelSchema"
    :validate="validate"
  >
    <template #form="{ value, busy }"><AiModelForm :value="value" :disabled="busy" /></template>
  </ManagementTable>
</template>
<script setup lang="ts">
  import ManagementTable from '/@/views/tb/components/ManagementTable.vue';
  import AiModelForm from './modelForm.vue';
  import { aiModels, getAiModel, saveAiModel, deleteAiModel } from '/@/api/tb/aiModel';
  import { aiModelSchema } from '/@/utils/tb/aiModels';
  const columns = [
    { title: '名称', dataIndex: 'name' },
    { title: '提供商', dataIndex: ['configuration', 'provider'] },
    { title: '模型', dataIndex: ['configuration', 'modelId'] },
    { title: '操作', key: 'actions' },
  ];
  const create = () => ({
    name: '',
    modelType: 'CHAT',
    configuration: {
      provider: 'OPENAI',
      modelId: '',
      providerConfig: { baseUrl: 'https://api.openai.com/v1', apiKey: '' },
    },
  });
  function validate(v: any) {
    if (v.name.length > 255) throw new Error('名称最多 255 字符');
    if (v.configuration.provider === 'GOOGLE_VERTEX_AI_GEMINI') {
      const key = JSON.parse(v.configuration.providerConfig.serviceAccountKey);
      if (!key || typeof key !== 'object' || Array.isArray(key)) throw new Error('服务账号密钥必须为 JSON 对象');
    }
  }
</script>
