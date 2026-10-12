<template>
  <Radio.Group v-model:value="mode" :disabled="disabled" class="my-2">
    <Radio.Button value="form">字段</Radio.Button><Radio.Button value="json">完整 JSON</Radio.Button>
  </Radio.Group>
  <SchemaFields v-if="mode === 'form'" :value="value" :schema="schema || inferSchema(value)" :disabled="disabled" />
  <template v-else>
    <SecretTextArea v-if="secret" :value="text" :disabled="disabled" @update:value="text = $event" />
    <Input.TextArea v-else v-model:value="text" :disabled="disabled" :rows="12" />
    <Button :disabled="disabled" class="my-2" @click="apply">应用 JSON 到草稿</Button>
    <Alert v-if="error" :message="error" type="error" />
  </template>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Radio, Input, Button, Alert } from 'ant-design-vue';
  import SchemaFields from './SchemaFields.vue';
  import SecretTextArea from './SecretTextArea.vue';
  import { inferSchema } from '/@/utils/tb/managementSchema';
  import type { Schema } from '/@/utils/tb/schema';
  import { pendingObjectDraft } from '/@/utils/tb/objectDraft';
  const props = defineProps<{ value: any; schema?: Schema; disabled?: boolean; secret?: boolean }>();
  const emit = defineEmits(['update:value']);
  const mode = ref('form'),
    text = ref(''),
    error = ref('');
  watch(text, () =>
    pendingObjectDraft(props.value, mode.value === 'json' && text.value !== JSON.stringify(props.value, null, 2)),
  );
  watch(
    () => props.value,
    (_value, old) => pendingObjectDraft(old, false),
  );
  onBeforeUnmount(() => pendingObjectDraft(props.value, false));
  watch(
    [() => props.value, mode],
    () => {
      text.value = JSON.stringify(props.value, null, 2);
      error.value = '';
    },
    { deep: true, immediate: true },
  );
  function apply() {
    try {
      const result = JSON.parse(text.value);
      if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
      emit('update:value', result);
      pendingObjectDraft(props.value, false);
      error.value = '';
    } catch {
      error.value = '请输入合法 JSON 对象';
    }
  }
</script>
