<template>
  <div class="p-4">
    <Alert v-if="error" :message="error" type="error" class="mb-3" />
    <p>绑定第二种验证方式后，登录需要密码和验证码。备用码每次使用后失效。</p>
    <div v-for="provider in providers" :key="provider" class="border p-3 my-2">
      <strong>{{ labels[provider] }}</strong>
      <template v-if="configs[provider]">
        <span class="mx-3"
          >已绑定{{ configs[provider]?.useByDefault ? '（默认）' : ''
          }}{{ provider === 'BACKUP_CODE' ? `，剩余 ${configs[provider]?.codesLeft || 0} 个备用码` : '' }}</span
        >
        <template v-if="!preToken">
          <Button
            v-if="provider !== 'BACKUP_CODE' && !configs[provider]?.useByDefault"
            size="small"
            :disabled="busy"
            @click="setDefault(provider)"
            >设为默认</Button
          >
          <Popconfirm title="确认解除该验证方式？" @confirm="remove(provider)"
            ><Button size="small" danger :disabled="busy">解除绑定</Button></Popconfirm
          >
        </template>
      </template>
      <Button
        v-else
        :disabled="busy || (provider === 'BACKUP_CODE' && !hasPrimary)"
        class="ml-3"
        @click="generate(provider)"
        >绑定</Button
      >
    </div>
    <div v-if="draft" class="border p-4 my-3">
      <h3>绑定{{ labels[draft.providerType] }}</h3>
      <template v-if="draft.providerType === 'TOTP'">
        <QrCode :value="draft.authUrl" :width="200" />
        <p>用认证器扫描二维码，输入当前 6 位验证码。</p>
        <Input :value="totpSecret" readonly />
      </template>
      <Input
        v-if="draft.providerType === 'EMAIL'"
        v-model:value="draft.email"
        placeholder="邮箱"
        :disabled="busy || sent"
      />
      <Input
        v-if="draft.providerType === 'SMS'"
        v-model:value="draft.phoneNumber"
        placeholder="电话号码（含国家区号）"
        :disabled="busy || sent"
      />
      <Button
        v-if="['EMAIL', 'SMS'].includes(draft.providerType)"
        :disabled="busy || cooldown > 0"
        class="my-2"
        @click="send"
        >{{ cooldown > 0 ? `${cooldown} 秒后重发` : '发送验证码' }}</Button
      >
      <template v-if="draft.providerType === 'BACKUP_CODE'"
        ><Alert type="warning" message="请先保存这些备用码，保存后无法重新查看。" /><div
          class="grid grid-cols-2 gap-2 my-3"
          ><code v-for="code in draft.codes" :key="code">{{ code }}</code></div
        ></template
      >
      <Input
        v-else
        v-model:value="code"
        placeholder="6 位验证码"
        autocomplete="one-time-code"
        :maxlength="6"
        :disabled="busy"
        class="my-3"
      />
      <Checkbox v-model:checked="draft.useByDefault" :disabled="busy || draft.providerType === 'BACKUP_CODE'"
        >作为默认验证方式</Checkbox
      >
      <div class="mt-3"
        ><Button type="primary" :loading="busy" @click="enroll">确认绑定</Button
        ><Button class="ml-2" :disabled="busy" @click="clearDraft">取消</Button></div
      >
    </div>
    <Button v-if="preToken && hasPrimary" type="primary" :loading="busy" @click="finish">完成设置并登录</Button>
  </div>
</template>
<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue';
  import { Alert, Button, Checkbox, Input, Popconfirm } from 'ant-design-vue';
  import { QrCode } from '/@/components/Qrcode';
  import { useUserStore } from '/@/store/modules/user';
  import {
    defaultTwoFa,
    deleteTwoFa,
    enrollTwoFa,
    finishTwoFaEnrollment,
    generateTwoFa,
    getAccountTwoFa,
    getTwoFaProviders,
    submitTwoFa,
    type Provider,
    type ProviderConfig,
  } from '/@/api/tb/twoFactorAuth';
  const props = defineProps<{ preToken?: string }>();
  const emit = defineEmits(['complete']);
  const user = useUserStore();
  const providers = ref<Provider[]>([]);
  const configs = ref<Partial<Record<Provider, ProviderConfig>>>({});
  const draft = ref<ProviderConfig>();
  const busy = ref(false);
  const error = ref('');
  const code = ref('');
  const sent = ref(false);
  const cooldown = ref(0);
  let epoch = 0;
  const labels = { TOTP: '认证器', EMAIL: '邮箱', SMS: '短信', BACKUP_CODE: '备用码' };
  const hasPrimary = computed(() => Object.keys(configs.value).some((p) => p !== 'BACKUP_CODE'));
  const totpSecret = computed(() => {
    try {
      return new URL(draft.value?.authUrl || '').searchParams.get('secret') || '';
    } catch {
      return '';
    }
  });
  const timer = setInterval(() => {
    if (cooldown.value > 0) cooldown.value--;
  }, 1000);
  function clearDraft() {
    draft.value = undefined;
    code.value = '';
    sent.value = false;
    cooldown.value = 0;
  }
  watch(
    () => [props.preToken, user.getUserInfo?.id?.id],
    async () => {
      const current = ++epoch;
      clearDraft();
      configs.value = {};
      error.value = '';
      try {
        const [list, account] = await Promise.all([getTwoFaProviders(props.preToken), getAccountTwoFa(props.preToken)]);
        if (current === epoch) {
          providers.value = list;
          configs.value = account?.configs || {};
        }
      } catch {
        if (current === epoch) error.value = '无法加载验证方式，请重新登录或检查权限';
      }
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    epoch++;
    clearInterval(timer);
    clearDraft();
    configs.value = {};
  });
  async function act(operation: () => Promise<any>, apply: (result: any) => void) {
    if (busy.value) return;
    busy.value = true;
    error.value = '';
    const current = epoch;
    try {
      const result = await operation();
      if (current === epoch) apply(result);
    } catch (e: any) {
      if (current === epoch)
        error.value =
          e?.response?.status === 429
            ? '操作过于频繁，请稍后重试'
            : e?.response?.status === 401
              ? '验证会话已过期，请重新登录'
              : '验证操作失败，请检查输入和服务器配置';
    } finally {
      busy.value = false;
    }
  }
  function generate(provider: Provider) {
    clearDraft();
    return act(
      () => generateTwoFa(provider, props.preToken),
      (config) => {
        draft.value = { ...config, useByDefault: !hasPrimary.value && provider !== 'BACKUP_CODE' };
      },
    );
  }
  function send() {
    if (!draft.value || cooldown.value > 0) return;
    if (draft.value.providerType === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.value.email || '')) {
      error.value = '请填写有效邮箱';
      return;
    }
    if (draft.value.providerType === 'SMS' && !/^\+[1-9]\d{1,14}$/.test(draft.value.phoneNumber || '')) {
      error.value = '请填写含国家区号的电话号码，例如 +8613800000000';
      return;
    }
    return act(
      () => submitTwoFa(draft.value!, props.preToken),
      (config) => {
        if (config) draft.value = { ...draft.value!, ...config };
        sent.value = true;
        cooldown.value = 30;
      },
    );
  }
  function enroll() {
    if (!draft.value) return;
    if (draft.value.providerType !== 'BACKUP_CODE' && !/^\d{6}$/.test(code.value)) {
      error.value = '请输入 6 位验证码';
      return;
    }
    if (['EMAIL', 'SMS'].includes(draft.value.providerType) && !sent.value) {
      error.value = '请先发送验证码';
      return;
    }
    return act(
      () => enrollTwoFa(draft.value!, code.value, props.preToken),
      (account) => {
        configs.value = account?.configs || {};
        clearDraft();
      },
    );
  }
  function setDefault(provider: Provider) {
    return act(
      () => defaultTwoFa(provider).then(() => getAccountTwoFa()),
      (account) => {
        configs.value = account?.configs || {};
      },
    );
  }
  function remove(provider: Provider) {
    return act(
      () => deleteTwoFa(provider).then(() => getAccountTwoFa()),
      (account) => {
        configs.value = account?.configs || {};
      },
    );
  }
  function finish() {
    return act(
      () => finishTwoFaEnrollment(props.preToken!),
      (pair) => emit('complete', pair),
    );
  }
</script>
