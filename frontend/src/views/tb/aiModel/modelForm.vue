<template>
  <SchemaFields :value="value" :schema="aiModelSchema(value)" :disabled="disabled || testing" />
  <div class="border-t pt-3">
    <p>连接测试会向所选提供商发送提示词，可能产生用量费用。</p>
    <Input.TextArea v-model:value="prompt" placeholder="测试提示词" :disabled="disabled || testing" />
    <Button class="my-2" :loading="testing" :disabled="disabled" @click="test">测试连接</Button>
    <Alert v-if="result" :message="result" :type="ok ? 'success' : 'error'" />
  </div>
</template>
<script setup lang="ts">
  import { ref, onBeforeUnmount, watch } from 'vue';
  import { Alert, Input, Button } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { testAiModel } from '/@/api/tb/aiModel';
  import { aiModelSchema, aiChatRequest } from '/@/utils/tb/aiModels';
  import { validateSchema } from '/@/utils/tb/schema';
  const props = defineProps<{ value: any; disabled?: boolean }>();
  const prompt = ref('Hello'),
    result = ref(''),
    ok = ref(false),
    testing = ref(false);
  let generation = 0;
  watch(
    () => props.value,
    () => {
      generation++;
      result.value = '';
      testing.value = false;
    },
  );
  onBeforeUnmount(() => {
    generation++;
    prompt.value = '';
  });
  async function test() {
    if (testing.value || props.disabled) return;
    let data: any;
    try {
      const errors = validateSchema(props.value, aiModelSchema(props.value));
      if (errors.length) throw new Error(errors[0]);
      data = aiChatRequest(props.value, prompt.value);
    } catch (e) {
      result.value = e instanceof Error ? e.message : '测试参数无效';
      ok.value = false;
      return;
    }
    const current = generation;
    testing.value = true;
    result.value = '';
    try {
      const response = await testAiModel(data);
      if (current !== generation) return;
      ok.value = response.status === 'SUCCESS';
      result.value = ok.value ? `连接成功：${response.text || ''}` : '连接失败，请检查提供商配置和后端日志';
    } catch {
      if (current === generation) {
        ok.value = false;
        result.value = '连接测试请求失败';
      }
    } finally {
      if (current === generation) testing.value = false;
    }
  }
</script>
