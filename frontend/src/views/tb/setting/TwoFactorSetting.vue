<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" />
    <SchemaFields v-if="draft" :value="draft" :schema="twoFaSchema" :disabled="busy" />
    <Popconfirm title="确认保存双因素策略？强制开启后，所选用户下次登录必须绑定验证方式。" @confirm="save"
      ><Button type="primary" :disabled="!draft" :loading="busy">保存策略</Button></Popconfirm
    >
    <Button class="ml-2" :disabled="busy" @click="load">重新加载</Button>
  </div>
</template>
<script setup lang="ts">
  import { onBeforeUnmount, onMounted, ref } from 'vue';
  import { cloneDeep } from 'lodash-es';
  import { Alert, Button, Popconfirm, message } from 'ant-design-vue';
  import SchemaFields from '../components/SchemaFields.vue';
  import { twoFaDefaults, twoFaSchema } from '/@/utils/tb/authSchemas';
  import { validateSchema } from '/@/utils/tb/schema';
  import { getTwoFaSettings, saveTwoFaSettings } from '/@/api/tb/twoFactorAuth';
  const draft = ref<any>();
  const busy = ref(false);
  const error = ref('');
  let epoch = 0;
  async function load() {
    if (busy.value) return;
    const current = ++epoch;
    busy.value = true;
    error.value = '';
    try {
      const settings = await getTwoFaSettings();
      if (current === epoch) draft.value = structuredClone(settings || twoFaDefaults);
    } catch {
      if (current === epoch) error.value = '策略加载失败';
    } finally {
      busy.value = false;
    }
  }
  onMounted(load);
  onBeforeUnmount(() => {
    epoch++;
    draft.value = undefined;
  });
  async function save() {
    if (busy.value || !draft.value) return;
    const errors = validateSchema(draft.value, twoFaSchema);
    const providers = draft.value.providers || [];
    if (new Set(providers.map((p) => p.providerType)).size !== providers.length) errors.push('验证方式不能重复');
    if (
      providers.some((p) => p.providerType === 'BACKUP_CODE') &&
      !providers.some((p) => p.providerType !== 'BACKUP_CODE')
    )
      errors.push('备用码不能单独开启');
    if (draft.value.enforceTwoFa && !providers.some((p) => p.providerType !== 'BACKUP_CODE'))
      errors.push('强制认证至少需要一种主要验证方式');
    if (providers.some((p) => p.providerType === 'SMS' && !p.smsVerificationMessageTemplate?.includes('${code}')))
      errors.push('短信模板必须包含 ${code}');
    if (errors.length) {
      error.value = errors.join('；');
      return;
    }
    busy.value = true;
    const current = epoch;
    try {
      const payload = cloneDeep(draft.value);
      payload.verificationCodeCheckRateLimit ||= null;
      await saveTwoFaSettings(payload);
      const saved = await getTwoFaSettings();
      if (current === epoch) {
        draft.value = saved;
        message.success('策略已保存');
      }
    } catch {
      if (current === epoch) error.value = '策略保存失败，请重新加载确认状态';
    } finally {
      busy.value = false;
    }
  }
</script>
