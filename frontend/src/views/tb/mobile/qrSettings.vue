<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" />
    <Button :loading="loading" :disabled="busy" @click="load">重新加载</Button>
    <template v-if="value">
      <SchemaFields :value="value" :schema="schema" :disabled="!sys || busy" />
      <template v-if="!value.useDefaultApp"
        ><p>移动应用包</p
        ><RemoteSelector
          :value="value.mobileAppBundleId?.id"
          :source="mobileBundles"
          :disabled="!sys || busy"
          @update:value="value.mobileAppBundleId = $event ? { entityType: 'MOBILE_APP_BUNDLE', id: $event } : null"
      /></template>
      <p>Google Play：{{ value.googlePlayLink || '未配置' }}；App Store：{{ value.appStoreLink || '未配置' }}</p>
      <Button v-if="sys" type="primary" :loading="busy" @click="save">保存设置</Button>
    </template>
    <p class="my-3">登录二维码含短期账号登录秘密，仅用于自己的移动端登录。</p>
    <Button :loading="generating" @click="generate">生成移动登录二维码</Button>
    <Modal :open="open" title="移动登录二维码" :footer="null" @cancel="clear">
      <QrCode v-if="link" :value="link" :width="280" />
      <Button @click="clear">清除并关闭</Button>
    </Modal>
  </div>
</template>
<script setup lang="ts">
  import { ref, onMounted, onBeforeUnmount } from 'vue';
  import { Alert, Button, Modal } from 'ant-design-vue';
  import { QrCode } from '/@/components/Qrcode';
  import SchemaFields from '/@/views/tb/components/SchemaFields.vue';
  import RemoteSelector from '/@/views/tb/components/RemoteSelector.vue';
  import { qrSettings, saveQrSettings, mobileBundles, mobileDeepLink } from '/@/api/tb/mobile';
  import { usePermission } from '/@/hooks/web/usePermission';
  import { Authority } from '/@/enums/authorityEnum';
  import { cloneDraft } from '/@/utils/tb/ruleGraph';
  import { validateSchema, type Schema } from '/@/utils/tb/schema';
  const { hasPermission } = usePermission(),
    sys = hasPermission(Authority.SYS_ADMIN),
    value = ref<any>(),
    error = ref(''),
    loading = ref(false),
    busy = ref(false),
    generating = ref(false),
    open = ref(false),
    link = ref('');
  let generation = 0,
    query = 0,
    linkQuery = 0;
  const schema: Schema = {
    useSystemSettings: { label: '使用系统设置', kind: 'boolean' },
    useDefaultApp: { label: '使用默认应用', kind: 'boolean' },
    androidEnabled: { label: '启用Android', kind: 'boolean' },
    iosEnabled: { label: '启用iOS', kind: 'boolean' },
    qrCodeConfig: {
      label: '二维码展示',
      kind: 'object',
      required: true,
      fields: {
        showOnHomePage: { label: '首页显示', kind: 'boolean' },
        badgeEnabled: { label: '显示商店徽章', kind: 'boolean' },
        badgePosition: { label: '徽章位置', options: ['LEFT', 'RIGHT'] },
        qrCodeLabelEnabled: { label: '显示标题', kind: 'boolean' },
        qrCodeLabel: { label: '标题' },
      },
    },
  };
  async function load() {
    const current = generation,
      ticket = ++query;
    loading.value = true;
    error.value = '';
    try {
      const data = await qrSettings();
      if (current === generation && ticket === query) value.value = cloneDraft(data);
    } catch {
      if (current === generation && ticket === query) error.value = '二维码设置读取失败';
    } finally {
      if (current === generation && ticket === query) loading.value = false;
    }
  }
  async function save() {
    if (!sys || busy.value || !value.value) return;
    const errors = validateSchema(value.value, schema);
    if (errors.length) {
      error.value = errors[0];
      return;
    }
    if (!value.value.useDefaultApp && !value.value.mobileAppBundleId?.id) {
      error.value = '请选择应用包';
      return;
    }
    const current = generation;
    busy.value = true;
    error.value = '';
    try {
      await saveQrSettings(cloneDraft(value.value));
      if (current === generation) await load();
    } catch {
      if (current === generation) error.value = '二维码配置保存失败';
    } finally {
      if (current === generation) busy.value = false;
    }
  }
  function clear() {
    linkQuery++;
    open.value = false;
    link.value = '';
    generating.value = false;
  }
  async function generate() {
    if (generating.value) return;
    const current = generation,
      ticket = ++linkQuery;
    generating.value = true;
    error.value = '';
    try {
      const data = await mobileDeepLink();
      if (current === generation && ticket === linkQuery) {
        link.value = data;
        open.value = true;
      }
    } catch {
      if (current === generation && ticket === linkQuery) error.value = '移动登录链接生成失败';
    } finally {
      if (current === generation && ticket === linkQuery) generating.value = false;
    }
  }
  onMounted(load);
  onBeforeUnmount(() => {
    generation++;
    clear();
    value.value = undefined;
  });
</script>
