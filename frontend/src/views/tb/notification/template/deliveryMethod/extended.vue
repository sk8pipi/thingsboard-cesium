<template>
  <SchemaFields :value="value" :schema="channelSchema(method)" />
  <template v-if="method === 'MOBILE_APP'"
    ><p>移动附加配置（JSON 对象）</p><Input.TextArea v-model:value="additional" :rows="5"
  /></template>
</template>
<script setup lang="ts">
  import { ref, watch } from 'vue';
  import { Input } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { channelSchema } from '/@/utils/tb/notificationChannels';
  import { validateSchema } from '/@/utils/tb/schema';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  const props = defineProps<{ method: string; initial?: any }>(),
    value = ref<any>({}),
    additional = ref('{}');
  function setFieldsValue(data: any) {
    value.value = cloneDraft(data);
    additional.value = JSON.stringify(data.additionalConfig || {}, null, 2);
  }
  watch(
    () => props.initial,
    (data) => setFieldsValue(data || {}),
    { immediate: true },
  );
  async function validate() {
    const errors = validateSchema(value.value, channelSchema(props.method));
    if (errors.length) throw new Error(errors[0]);
    const result = cloneDraft(value.value);
    result.method = props.method;
    result.enabled = true;
    if (props.method === 'MOBILE_APP') {
      const data = JSON.parse(additional.value);
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('附加配置必须为JSON对象');
      result.additionalConfig = data;
    }
    return result;
  }
  defineExpose({ setFieldsValue, validate });
</script>
