<template>
  <AuthenticationLogin
    v-if="!userStore.pendingMfa"
    :sub-title="'请输入 Thingsboard 账户信息开始进入系统'"
    :form-schema="formSchema"
    :loading="loading"
    @submit="handleLogin"
  >
    <template #third-party-login>
      <Button
        v-for="client in oauthClients"
        :key="client.url"
        class="my-2 mr-2"
        :disabled="loading"
        @click="externalLogin(client.url)"
        >{{ client.name }}</Button
      >
      <TechSupport />
    </template>
  </AuthenticationLogin>
  <TwoFactorChallenge
    v-else
    :token="userStore.pendingMfa.token"
    :scope="userStore.pendingMfa.scope"
    @complete="completeMfa"
    @cancel="userStore.pendingMfa = undefined"
  />
</template>
<script lang="ts" setup>
  import { computed, ref, onMounted, onBeforeUnmount, toRaw } from 'vue';
  import { useUserStore } from '/@/store/modules/user';
  import { AuthenticationLogin } from '/@/components/Authentication';
  import { Button, message } from 'ant-design-vue';
  import TwoFactorChallenge from './TwoFactorChallenge.vue';
  import { getPublicOAuthClients } from '/@/api/tb/oauth2';
  import { consumeOAuthCallback } from '/@/utils/tb/oauthCallback';
  import type { AuthPair } from '/@/utils/tb/authFlow';
  import { useI18n } from '/@/hooks/web/useI18n';
  import { useMessage } from '/@/hooks/web/useMessage';
  import TechSupport from './techSupport.vue';
  import { FormSchema } from '/@/components/Form';
  import { userInfoApi } from '/@/api/tb/login';

  defineOptions({ name: 'Login' });
  const { showMessage, notification } = useMessage();

  const { t } = useI18n();
  const userStore = useUserStore();
  const loading = ref(false);
  const oauthClients = ref<{ name: string; url: string }[]>([]);
  let alive = true;
  onBeforeUnmount(() => {
    alive = false;
    userStore.pendingMfa = undefined;
  });
  async function completeMfa(pair: AuthPair) {
    loading.value = true;
    try {
      await userStore.completeLogin(pair);
    } catch {
      showMessage('登录失败，请返回密码登录重试');
    } finally {
      loading.value = false;
    }
  }
  function externalLogin(value: string) {
    try {
      const url = new URL(value, window.location.origin);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      url.searchParams.set('prevUri', '/auth/login?oauth2=1');
      window.location.assign(url.toString());
    } catch {
      showMessage('身份源授权地址无效');
    }
  }

  const formSchema = computed((): FormSchema[] => {
    return [
      {
        component: 'Input',
        field: 'username',
        label: t('sys.login.account'),
        componentProps: {
          placeholder: t('sys.login.accountPlaceholder'),
          size: 'large',
        },
        required: true,
      },
      {
        component: 'InputPassword',
        field: 'password',
        label: t('sys.login.password'),
        componentProps: {
          placeholder: t('sys.login.passwordPlaceholder'),
          size: 'large',
        },
        required: true,
      },
    ];
  });

  onMounted(async () => {
    setTimeout(() => message.destroy());
    const callback = consumeOAuthCallback();
    if (callback?.error) showMessage(callback.error);
    if (callback?.pair) {
      await completeMfa(callback.pair);
      return;
    }
    getPublicOAuthClients()
      .then((clients) => {
        if (alive) oauthClients.value = clients;
      })
      .catch(() => {});
    if (!userStore.getToken || userStore.pendingMfa) return;
    const epoch = userStore.authEpoch;
    const token = userStore.getToken;
    try {
      const res = await userInfoApi('none');
      if (!alive || epoch !== userStore.authEpoch || token !== userStore.getToken) return;
      if (res) {
        // 如果已经登录，根据业务需要，是否自动跳转到系统首页
        await userStore.afterLoginAction(res, true, epoch);
        return;
      }
    } catch (error: any) {
      const err: string = error?.toString?.() ?? '';
      if (error?.code === 'ECONNABORTED' && err.indexOf('timeout of') !== -1) {
        showMessage(t('sys.api.apiTimeoutMessage'));
      } else if (err.indexOf('Network Error') !== -1) {
        showMessage(t('sys.api.networkExceptionMsg'));
      } else if (error?.code === 'ERR_BAD_RESPONSE') {
        showMessage(t('sys.api.apiRequestFailed'));
      }
    }
  });

  async function handleLogin(data: Recordable) {
    if (loading.value) return;
    try {
      if (!data) return;
      loading.value = true;
      const res = await userStore.login(
        toRaw({
          password: data.password,
          username: data.username,
        }),
      );

      if (res) {
        notification.success({
          message: t('sys.login.loginSuccessTitle'),
          description: `${t('sys.login.loginSuccessDesc')}: ${res.firstName || res.email}`,
          duration: 1,
        });
      }
    } catch (error: any) {
      const err: string = error?.toString?.() ?? '';
      if (error?.code === 'ECONNABORTED' && err.indexOf('timeout of') !== -1) {
        showMessage(t('sys.api.apiTimeoutMessage'));
      } else if (err.indexOf('Network Error') !== -1) {
        showMessage(t('sys.api.networkExceptionMsg'));
      } else if (error?.code === 'ERR_BAD_RESPONSE') {
        showMessage(t('sys.api.apiRequestFailed'));
      }
    } finally {
      loading.value = false;
    }
  }
</script>
