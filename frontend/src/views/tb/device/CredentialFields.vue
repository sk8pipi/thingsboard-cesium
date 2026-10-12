<template>
  <Select
    :value="value.credentialsType"
    :disabled="disabled"
    :options="types.map((value) => ({ value, label: value }))"
    style="width: 100%"
    @change="changeType(String($event))"
  />
  <template v-if="value.credentialsType === 'ACCESS_TOKEN'">
    <Input.Password
      v-model:value="value.credentialsId"
      :disabled="disabled"
      autocomplete="new-password"
      class="my-3"
      placeholder="Access Token"
    />
    <Button v-if="!disabled" @click="value.credentialsId = randomDeviceSecret()">生成 Token</Button>
  </template>
  <SchemaFields
    v-else-if="value.credentialsType === 'MQTT_BASIC'"
    :value="value.mqtt"
    :schema="mqttSchema"
    :disabled="disabled"
  />
  <Input.TextArea
    v-else-if="value.credentialsType === 'X509_CERTIFICATE'"
    v-model:value="value.credentialsValue"
    :disabled="disabled"
    :rows="6"
    class="my-3"
    placeholder="X.509 PEM 证书"
  />
  <SchemaFields
    v-else-if="value.credentialsType === 'LWM2M_CREDENTIALS'"
    :value="value.lwm2m"
    :schema="lwm2mCredentialSchema"
    :disabled="disabled"
  />
</template>
<script setup lang="ts">
  import { Select, Input, Button } from 'ant-design-vue';
  import SchemaFields from '../components/SchemaFields.vue';
  import { newCredentialDraft, randomDeviceSecret, lwm2mCredentialSchema } from '/@/utils/tb/deviceOnboarding';
  const props = defineProps<{ value: any; types: string[]; disabled?: boolean }>();
  const mqttSchema = {
    clientId: { label: 'Client ID' },
    userName: { label: '用户名' },
    password: { label: '密码', kind: 'secret' as const },
  };
  function changeType(type: string) {
    Object.assign(props.value, newCredentialDraft(type));
  }
</script>
