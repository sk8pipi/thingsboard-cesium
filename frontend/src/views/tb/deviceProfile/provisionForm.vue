<template>
  <div>
    <Select
      :value="value.type"
      :options="PROVISION_TYPE_OPTIONS"
      style="width: 100%"
      @change="changeType(String($event))"
    />
    <SchemaFields :value="value" :schema="schema" />
    <Button v-if="['ALLOW_CREATE_NEW_DEVICES', 'CHECK_PRE_PROVISIONED_DEVICES'].includes(value.type)" @click="generate"
      >生成新的 Key / Secret</Button
    >
    <Alert
      v-if="value.type !== 'DISABLED'"
      message="设备预配使用设备配置中的 Key 和 Secret，设备需向原生 /api/v1/provision 或 MQTT /provision 发起请求。已有密钥仅在显式生成后轮换。"
      class="my-3"
    />
  </div>
</template>
<script setup lang="ts">
  import { ref, computed } from 'vue';
  import { Select, Button, Alert } from 'ant-design-vue';
  import { PROVISION_TYPE_OPTIONS } from '/@/enums/deviceEnum';
  import { randomDeviceSecret } from '/@/utils/tb/deviceOnboarding';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  import SchemaFields from '../components/SchemaFields.vue';
  const value = ref<any>({ type: 'DISABLED' });
  const schema = computed(
    (): Schema =>
      value.value.type === 'X509_CERTIFICATE_CHAIN'
        ? {
            provisionDeviceSecret: { label: 'PEM 证书链', required: true },
            certificateRegExPattern: { label: 'CN 正则表达式', required: true },
            allowCreateNewDevicesByX509Certificate: { label: '允许创建新设备', kind: 'boolean' },
          }
        : value.value.type === 'DISABLED'
          ? {}
          : {
              provisionDeviceKey: { label: 'Provision Device Key', required: true },
              provisionDeviceSecret: { label: 'Provision Device Secret', kind: 'secret', required: true },
            },
  );
  function generate() {
    value.value.provisionDeviceKey = randomDeviceSecret();
    value.value.provisionDeviceSecret = randomDeviceSecret();
  }
  function changeType(type: string) {
    if (type === value.value.type) return;
    value.value = { type };
    if (type === 'X509_CERTIFICATE_CHAIN')
      Object.assign(value.value, { certificateRegExPattern: '(.*)', allowCreateNewDevicesByX509Certificate: true });
    else if (type !== 'DISABLED') generate();
  }
  function setFieldsValue(data: any) {
    value.value = cloneDraft(data || { type: 'DISABLED' });
    if (
      value.value.type === 'X509_CERTIFICATE_CHAIN' &&
      value.value.certificateValue &&
      !value.value.provisionDeviceSecret
    )
      value.value.provisionDeviceSecret = value.value.certificateValue;
    delete value.value.certificateValue;
  }
  function getFieldsValue() {
    return cloneDraft(value.value);
  }
  async function validate() {
    const errors = validateSchema(value.value, schema.value);
    if (errors.length) throw new Error(errors[0]);
    if (value.value.type === 'X509_CERTIFICATE_CHAIN') {
      try {
        new RegExp(value.value.certificateRegExPattern);
      } catch {
        throw new Error('CN 正则表达式无效');
      }
    }
    return getFieldsValue();
  }
  function resetFields() {
    value.value = { type: 'DISABLED' };
  }
  defineExpose({ setFieldsValue, getFieldsValue, validate, resetFields });
</script>
