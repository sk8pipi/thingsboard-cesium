<template>
  <div>
    <Segmented v-model:value="mode" :options="['单向 RPC', '双向 RPC', '持久化记录']" />
    <PersistentRpc v-if="mode === '持久化记录'" :device-id="entityId" />
    <template v-else>
      <SchemaFields :value="form" :schema="schema" />
      <Alert v-if="error" :message="error" type="error" />
      <Button type="primary" :loading="busy" @click="send">发送 {{ mode }}</Button>
      <pre v-if="result" class="bg-gray-100 my-3 p-3 overflow-auto">{{ result }}</pre>
    </template>
  </div>
</template>
<script setup lang="ts">
  import { ref, watch, onBeforeUnmount } from 'vue';
  import { Segmented, Alert, Button } from 'ant-design-vue';
  import { rpcSendTwoway, rpcSendOneway } from '/@/api/tb/rpc';
  import { rpcRequest } from '/@/utils/tb/deviceOnboarding';
  import SchemaFields from '../components/SchemaFields.vue';
  import PersistentRpc from './PersistentRpc.vue';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  const props = defineProps<{ entityType: string; entityId: string }>();
  const mode = ref('单向 RPC'),
    busy = ref(false),
    result = ref(''),
    error = ref('');
  const fresh = () => ({
    method: '',
    params: '{}',
    timeout: 10000,
    persistent: false,
    retries: 0,
    additionalInfo: '{}',
  });
  const form = ref<any>(fresh());
  const schema: Schema = {
    method: { label: '命令', required: true },
    params: { label: '参数（任意 JSON）', required: true },
    timeout: { label: '超时（毫秒）', kind: 'number', min: 5000, integer: true, required: true },
    persistent: { label: '持久化 RPC', kind: 'boolean' },
    retries: { label: '重试次数', kind: 'number', min: 0, integer: true, visible: (v) => v.persistent },
    expirationTime: { label: '绝对过期时间（Unix 毫秒，覆盖超时）', kind: 'number', min: 1, integer: true },
    additionalInfo: { label: '附加信息（JSON 对象）' },
  };
  let generation = 0;
  watch(
    () => props.entityId,
    () => {
      generation++;
      form.value = fresh();
      error.value = '';
      result.value = '';
      busy.value = false;
    },
  );
  onBeforeUnmount(() => generation++);
  async function send() {
    if (busy.value) return;
    let request: any;
    try {
      const errors = validateSchema(form.value, schema);
      if (errors.length) throw new Error(errors[0]);
      request = rpcRequest(form.value);
    } catch (e: any) {
      error.value = e.message || '输入格式无效';
      return;
    }
    const current = generation;
    busy.value = true;
    error.value = '';
    result.value = '';
    try {
      const response = await (mode.value === '双向 RPC' ? rpcSendTwoway : rpcSendOneway)(props.entityId, request);
      if (current !== generation) return;
      result.value = response ? JSON.stringify(response, null, 2) : '命令已接受';
    } catch {
      if (current === generation) error.value = 'RPC 发送失败，请检查权限、设备状态和服务端日志';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
</script>
