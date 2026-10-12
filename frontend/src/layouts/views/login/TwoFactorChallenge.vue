<template>
  <div class="p-4 border rounded">
    <h2>双因素验证</h2>
    <Alert v-if="error" :message="error" type="error" class="my-3" />
    <TwoFactorAccount
      v-if="scope === 'MFA_CONFIGURATION_TOKEN'"
      :pre-token="token"
      @complete="emit('complete', $event)"
    />
    <template v-else>
      <Select
        v-model:value="provider"
        :options="providers.map((p) => ({ value: p.type, label: `${labels[p.type]} ${p.contact || ''}` }))"
        :disabled="busy"
        class="w-full my-3"
        @change="resetCode"
      />
      <Button v-if="provider === 'EMAIL' || provider === 'SMS'" :disabled="busy || cooldown > 0" @click="send">{{
        cooldown > 0 ? `${cooldown} 秒后重发` : '发送验证码'
      }}</Button>
      <Input
        v-model:value="code"
        :maxlength="provider === 'BACKUP_CODE' ? 8 : 6"
        autocomplete="one-time-code"
        placeholder="验证码"
        class="my-3"
        :disabled="busy"
        @press-enter="verify"
      />
      <Button type="primary" :loading="busy" :disabled="!provider" @click="verify">验证并登录</Button>
    </template>
    <Button class="ml-2" :disabled="busy" @click="emit('cancel')">返回密码登录</Button>
  </div>
</template>
<script setup lang="ts">
  import { onBeforeUnmount, ref, watch } from 'vue';
  import { Alert, Button, Input, Select } from 'ant-design-vue';
  import TwoFactorAccount from '../account/TwoFactorAccount.vue';
  import { checkTwoFaCode, getLoginTwoFa, sendTwoFaCode, type Provider } from '/@/api/tb/twoFactorAuth';
  import type { MfaScope } from '/@/utils/tb/authFlow';
  const props = defineProps<{ token: string; scope: MfaScope }>();
  const emit = defineEmits(['complete', 'cancel']);
  const providers = ref<
    { type: Provider; default: boolean; contact?: string; minVerificationCodeSendPeriod: number }[]
  >([]);
  const provider = ref<Provider>();
  const code = ref('');
  const cooldown = ref(0);
  const busy = ref(false);
  const error = ref('');
  let epoch = 0;
  const labels = { TOTP: '认证器', EMAIL: '邮箱', SMS: '短信', BACKUP_CODE: '备用码' };
  const timer = setInterval(() => {
    if (cooldown.value > 0) cooldown.value--;
  }, 1000);
  const nextAllowed = new Map<Provider, number>();
  function resetCode() {
    code.value = '';
    cooldown.value = Math.max(
      0,
      Math.ceil(((provider.value && nextAllowed.get(provider.value)) || 0) / 1000 - Date.now() / 1000),
    );
  }
  watch(
    () => props.token,
    async () => {
      const current = ++epoch;
      code.value = '';
      error.value = '';
      provider.value = undefined;
      cooldown.value = 0;
      providers.value = [];
      nextAllowed.clear();
      if (props.scope !== 'PRE_VERIFICATION_TOKEN') return;
      try {
        const result = await getLoginTwoFa(props.token);
        if (current === epoch) {
          providers.value = result;
          provider.value = result.find((p) => p.default)?.type || result[0]?.type;
        }
      } catch {
        if (current === epoch) error.value = '无法加载验证方式，请重新登录';
      }
    },
    { immediate: true },
  );
  onBeforeUnmount(() => {
    epoch++;
    clearInterval(timer);
    code.value = '';
  });
  async function execute(operation: () => Promise<any>, apply: (result: any) => void) {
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
          e?.response?.status === 401
            ? '验证会话已过期，请返回密码登录'
            : e?.response?.status === 429
              ? '验证次数或发送频率超过限制，请稍后再试'
              : '验证码不正确或已过期';
    } finally {
      busy.value = false;
    }
  }
  function send() {
    if (!provider.value || cooldown.value) return;
    const selected = provider.value;
    return execute(
      () => sendTwoFaCode(selected, props.token),
      () => {
        const seconds = providers.value.find((p) => p.type === selected)?.minVerificationCodeSendPeriod || 30;
        nextAllowed.set(selected, Date.now() + seconds * 1000);
        resetCode();
      },
    );
  }
  function verify() {
    if (!provider.value) return;
    if (!(provider.value === 'BACKUP_CODE' ? /^[0-9a-f]{8}$/ : /^\d{6}$/).test(code.value)) {
      error.value = '验证码格式不正确';
      return;
    }
    return execute(
      () => checkTwoFaCode(provider.value!, code.value, props.token),
      (pair) => {
        code.value = '';
        emit('complete', pair);
      },
    );
  }
</script>
