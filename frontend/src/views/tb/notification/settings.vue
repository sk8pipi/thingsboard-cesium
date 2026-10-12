<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <Button :loading="loading" :disabled="busy" @click="load">重新加载</Button>
    <template v-if="value">
      <p class="my-3">Slack 使用当前租户的 Bot Token。Teams 的 Webhook 在接收者组中配置。</p>
      <SchemaFields :value="value.deliveryMethodsConfigs" :schema="schema" :disabled="busy" />
      <p v-if="sys">移动通知使用系统 Firebase 服务账号。移除配置后保存会关闭该提供商。</p>
      <Popconfirm title="保存通知提供商配置？将影响后续通知发送。" @confirm="save"
        ><Button type="primary" :loading="busy">保存配置</Button></Popconfirm
      >
    </template>
    <p class="my-3">当前可用通道：{{ available.join('、') || '未加载或无可用通道' }}</p>
  </div>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Popconfirm } from 'ant-design-vue';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import { getNotificationSettings, saveNotificationSettings, getDeliveryMethods } from '/@/api/tb/notification';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  const { hasPermission } = usePermission(),
    sys = hasPermission(Authority.SYS_ADMIN),
    value = ref<any>(),
    available = ref<string[]>([]),
    error = ref(''),
    loading = ref(false),
    busy = ref(false);
  let generation = 0,
    query = 0;
  const schema: Schema = {
    SLACK: {
      label: 'Slack',
      kind: 'object',
      default: { method: 'SLACK', botToken: '' },
      fields: { botToken: { label: 'Bot Token', kind: 'secret', required: true } },
    },
    ...(sys
      ? {
          MOBILE_APP: {
            label: 'Firebase 移动推送',
            kind: 'object' as const,
            default: {
              method: 'MOBILE_APP',
              firebaseServiceAccountCredentialsFileName: 'service-account.json',
              firebaseServiceAccountCredentials: '',
            },
            fields: {
              firebaseServiceAccountCredentialsFileName: { label: '服务账号文件名', required: true },
              firebaseServiceAccountCredentials: {
                label: '服务账号 JSON',
                kind: 'secret' as const,
                multiline: true,
                required: true,
              },
            },
          },
        }
      : {}),
  };
  async function load() {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    value.value = undefined;
    try {
      const [settings, methods] = await Promise.all([getNotificationSettings(), getDeliveryMethods()]);
      if (current !== generation || ticket !== query) return;
      value.value = cloneDraft(settings);
      value.value.deliveryMethodsConfigs ??= {};
      available.value = methods;
    } catch {
      if (current === generation && ticket === query) error.value = '通知配置读取失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  async function save() {
    if (busy.value || !value.value) return;
    const data = cloneDraft(value.value);
    if (!sys) delete data.deliveryMethodsConfigs.MOBILE_APP;
    const errors = validateSchema(data.deliveryMethodsConfigs, schema);
    if (errors.length) {
      error.value = errors[0];
      return;
    }
    for (const [method, config] of Object.entries(data.deliveryMethodsConfigs)) (config as any).method = method;
    if (data.deliveryMethodsConfigs.MOBILE_APP) {
      try {
        const json = JSON.parse(data.deliveryMethodsConfigs.MOBILE_APP.firebaseServiceAccountCredentials);
        if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error();
      } catch {
        error.value = '服务账号必须为 JSON 对象';
        return;
      }
    }
    const current = generation;
    busy.value = true;
    error.value = '';
    try {
      await saveNotificationSettings(data);
      if (current === generation) await load();
    } catch {
      if (current === generation) error.value = '通知配置保存失败，草稿已保留';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  onMounted(load);
  onBeforeUnmount(() => {
    generation++;
    value.value = undefined;
  });
</script>
