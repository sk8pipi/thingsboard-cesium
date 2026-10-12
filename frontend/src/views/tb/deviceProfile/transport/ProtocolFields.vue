<template>
  <Alert v-if="error" :message="error" type="error" class="my-3" />
  <p v-if="draft.type === 'LWM2M'">资源映射的键使用对象、实例或资源路径；保留已有路径中的对象版本。</p>
  <SchemaFields :value="draft" :schema="draft.type === 'SNMP' ? snmpSchema : lwm2mSchema" />
</template>
<script setup lang="ts">
  import { ref } from 'vue';
  import { cloneDeep } from 'lodash-es';
  import { Alert } from 'ant-design-vue';
  import SchemaFields from '../../components/SchemaFields.vue';
  import { snmpSchema, lwm2mSchema, validateTransport } from '/@/utils/tb/transportSchemas';
  const draft = ref<any>({});
  const error = ref('');
  function setFieldsValue(value: any) {
    draft.value = cloneDeep(value);
    error.value = '';
  }
  async function validate() {
    const errors = validateTransport(draft.value);
    error.value = errors.join('；');
    if (errors.length) throw new Error(error.value);
    const value = cloneDeep(draft.value);
    if (value.type === 'SNMP')
      value.communicationConfigs.forEach((g) => {
        if (!['TELEMETRY_QUERYING', 'CLIENT_ATTRIBUTES_QUERYING'].includes(g.spec)) delete g.queryingFrequencyMs;
      });
    return value;
  }
  defineExpose({ setFieldsValue, validate, getFieldsValue: () => cloneDeep(draft.value) });
</script>
