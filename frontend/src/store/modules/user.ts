import type { JwtPair, UserInfo } from '/#/store';
import { authScope, type AuthPair, type MfaScope } from '/@/utils/tb/authFlow';
import type { ErrorMessageMode } from '/#/axios';
import { defineStore } from 'pinia';
import { store } from '/@/store';
import { PageEnum } from '/@/enums/pageEnum';
import { TOKEN_KEY, USER_INFO_KEY, SESSION_TIMEOUT_KEY, REFRESH_TOKEN_KEY, AUTHORITY_KEY } from '/@/enums/cacheEnum';
import { getAuthCache, setAuthCache } from '/@/utils/auth';
import { loginApi, logoutApi, userInfoApi, LoginParams } from '/@/api/tb/login';
// import { useI18n } from '/@/hooks/web/useI18n';
// import { useMessage } from '/@/hooks/web/useMessage';
import { router, resetRouter } from '/@/router';
import { usePermissionStore } from '/@/store/modules/permission';
import { useMultipleTabStore } from '/@/store/modules/multipleTab';
import { RouteRecordRaw } from 'vue-router';
import { PAGE_NOT_FOUND_ROUTE } from '/@/router/routes/basic';
import { useGlobSetting } from '/@/hooks/setting';
import logoImg from '/@/assets/images/logo.png';
import { mitt, Emitter } from '/@/utils/mitt';
import { Authority } from '/@/enums/authorityEnum';
import { getExpiration } from '/@/utils/jwt';
import { publicPath } from '/@/utils/env';
import { getSystemParams, SystemParams } from '/@/api/tb/systemInfo';
import { getUserToken } from '/@/api/tb/user';
import { useLocale } from '/@/locales/useLocale';
import type { LocaleType } from '/#/config';
import { localeList } from '/@/settings/localeSetting';

const { changeLocale, getLocale } = useLocale();

interface UserState {
  userInfo: Nullable<UserInfo>;
  token?: string;
  refreshToken?: string;
  authority?: Authority | string;
  sessionTimeout?: boolean;
  lastUpdateTime: number;
  systemParams?: SystemParams;
  pageCache: any;
  emitter: Emitter<any>;
  pendingMfa?: { token: string; scope: MfaScope };
  authEpoch: number;
}

export const useUserStore = defineStore('app-user', {
  state: (): UserState => ({
    // user info
    userInfo: null,
    // token
    token: undefined,
    // authority
    authority: undefined,
    // Whether the login expired
    sessionTimeout: undefined,
    // Last fetch time
    lastUpdateTime: 0,
    // 系统参数
    systemParams: undefined,
    // 刷新页面及销毁的缓存
    pageCache: {},
    // 全局事件
    emitter: mitt(),
    authEpoch: 0,
  }),
  getters: {
    getUserInfo(): UserInfo {
      return this.userInfo || getAuthCache<UserInfo>(USER_INFO_KEY) || {};
    },
    getToken(): string {
      return this.token || getAuthCache<string>(TOKEN_KEY);
    },
    getRefreshToken(): string {
      return this.refreshToken || getAuthCache<string>(REFRESH_TOKEN_KEY);
    },
    getAuthority(): Authority | string {
      return this.authority ?? getAuthCache<Authority | string>(AUTHORITY_KEY);
    },
    getSessionTimeout(): boolean {
      return !!(this.sessionTimeout || getAuthCache<boolean>(SESSION_TIMEOUT_KEY));
    },
    getLastUpdateTime(): number {
      return this.lastUpdateTime;
    },
    getPageCache(): any {
      return this.pageCache;
    },
    getEmitter(): any {
      return this.emitter;
    },
  },
  actions: {
    setToken(token: JwtPair | undefined) {
      if (token && authScope(token) !== 'SESSION') throw new Error('二次验证凭证不能建立登录会话');
      this.token = token?.token || undefined;
      this.refreshToken = token?.refreshToken || undefined;
      this.lastUpdateTime = new Date().getTime();
      setAuthCache(TOKEN_KEY, token?.token);
      setAuthCache(REFRESH_TOKEN_KEY, token?.refreshToken);
      this.setTbNativeSession(token);
    },

    setTbNativeSession(token: JwtPair | undefined) {
      if (!token) {
        ['jwt_token', 'jwt_token_expiration', 'refresh_token', 'refresh_token_expiration'].forEach((key) =>
          localStorage.removeItem(key),
        );
        return;
      }
      // 设置thingsboard 平台原生的 token 方便IFRAME 访问
      if (token?.token) {
        localStorage.setItem('jwt_token', token.token);
        localStorage.setItem('jwt_token_expiration', getExpiration(token.token)?.getTime().toString() || '');
      }
      if (token?.refreshToken) {
        localStorage.setItem('refresh_token', token.refreshToken);
        localStorage.setItem('refresh_token_expiration', getExpiration(token.refreshToken)?.getTime().toString() || '');
      }
    },

    setSessionTimeout(flag: boolean) {
      this.sessionTimeout = flag;
      setAuthCache(SESSION_TIMEOUT_KEY, flag);
    },
    setUserInfo(info: UserInfo | null) {
      if (info) {
        const { ctxPath } = useGlobSetting();
        let url = info.additionalInfo?.avatarUrl || `${publicPath}/resource/img/avatar.jpg`;
        const avatarUrl = url || logoImg;
        info.additionalInfo = { ...info.additionalInfo, avatarUrl: avatarUrl };
        this.setAuthority(info.authority);
      }
      this.userInfo = info;
      this.lastUpdateTime = new Date().getTime();
      setAuthCache(USER_INFO_KEY, info);
    },
    setAuthority(authority: Authority | string | undefined) {
      this.authority = authority;
      setAuthCache(AUTHORITY_KEY, authority);
    },
    resetState() {
      this.authEpoch++;
      this.pendingMfa = undefined;
      this.userInfo = null;
      this.token = '';
      this.authority = undefined;
      this.sessionTimeout = true;
    },
    setPageCache(key: string, value: any) {
      this.pageCache[key] = value;
    },
    getPageCacheByKey(key: string, defaultValue?: any): any {
      if (!this.pageCache[key] && defaultValue) {
        this.pageCache[key] = defaultValue;
      }
      return this.pageCache[key];
    },
    async login(
      params: LoginParams & {
        goHome?: boolean;
        mode?: ErrorMessageMode;
      },
    ) {
      const { goHome = true, mode, ...loginParams } = params;
      const current = ++this.authEpoch;
      this.pendingMfa = undefined;
      const jwtPair = await loginApi(loginParams, mode);
      if (current !== this.authEpoch) return null;
      if (!jwtPair) {
        throw new Error('Login failed, please try again!');
      }
      const scope = authScope(jwtPair);
      if (scope !== 'SESSION') {
        this.setToken(undefined);
        this.setUserInfo(null);
        this.setAuthority(undefined);
        this.setSessionTimeout(true);
        this.pendingMfa = { token: jwtPair.token, scope };
        return null;
      }
      return this.completeLogin(jwtPair, goHome);
    },
    async completeLogin(pair: AuthPair, goHome = true) {
      if (authScope(pair) !== 'SESSION') throw new Error('请先完成二次验证');
      const current = ++this.authEpoch;
      this.pendingMfa = undefined;
      this.setToken(pair as JwtPair);
      try {
        const res = await userInfoApi();
        if (current !== this.authEpoch || this.getToken !== pair.token) return null;
        await this.afterLoginAction(res, goHome, current);
        return res;
      } catch (error) {
        if (current === this.authEpoch) {
          this.setToken(undefined);
          this.setUserInfo(null);
          this.setSessionTimeout(true);
        }
        throw error;
      }
    },
    // async afterLoginAction(goHome?: boolean): Promise<GetUserInfoModel | null> {
    async afterLoginAction(res: UserInfo, goHome?: boolean, current?: number) {
      current ??= this.authEpoch;
      if (current !== this.authEpoch) return null;
      const permissionStore = usePermissionStore();
      const authorityChanged = Boolean(this.getAuthority && this.getAuthority !== res.authority);

      if (authorityChanged && permissionStore.isDynamicAddedRoute) {
        resetRouter();
        permissionStore.resetState();
        useMultipleTabStore().resetState();
      }

      this.setUserInfo(res);
      this.initPageCache(res);
      this.setSessionTimeout(false);
      const systemParams = await getSystemParams();
      if (current !== this.authEpoch) return null;
      this.systemParams = systemParams;
      // 设置后端存储的语言语言
      if (res.additionalInfo?.lang) {
        await this.changeUserLocale(res.additionalInfo?.lang);
        if (current !== this.authEpoch) return null;
      }
      if (!permissionStore.isDynamicAddedRoute) {
        const routes = await permissionStore.buildRoutesAction();
        if (current !== this.authEpoch) return null;
        routes.forEach((route) => {
          router.addRoute(route as unknown as RouteRecordRaw);
        });
        router.addRoute(PAGE_NOT_FOUND_ROUTE as unknown as RouteRecordRaw);
        permissionStore.setDynamicAddedRoute(true);
      }
      if (goHome) {
        const currentRoute = router.currentRoute.value;
        const redirect = currentRoute.query.redirect;
        if (redirect) {
          await router.replace(decodeURIComponent(redirect as string));
          return res || null;
        }

        const a = res.authority; // 你项目里是 Authority 枚举/字符串
        const scope = a === 'SYS_ADMIN' ? 'sys' : a === 'TENANT_ADMIN' ? 'tenant' : 'user';

        await router.replace(`/map-home?scope=${scope}`);
      }
      return res || null;
    },
    async loginAsUser(userId: string) {
      const current = ++this.authEpoch;
      this.pendingMfa = undefined;
      const systemParams = await this.getSystemParams();
      if (current !== this.authEpoch) return null;
      if (!systemParams.userTokenAccessEnabled) {
        throw new Error('ThingsBoard 后端未启用用户身份切换功能');
      }

      const jwtPair = await getUserToken(userId);
      if (current !== this.authEpoch) return null;
      this.setToken(jwtPair);
      this.setSessionTimeout(false);

      const userInfo = await userInfoApi();
      if (current !== this.authEpoch) return null;
      await this.afterLoginAction(userInfo, true, current);
      return userInfo;
    },
    async getUserInfoAction() {
      // ✅ 1) 没 token：直接不请求，避免 /api/auth/user 401
      const token = this.getToken;
      const current = this.authEpoch;
      if (!token) {
        return null;
      }

      try {
        // ✅ 2) 有 token 才请求
        const res = await userInfoApi();
        if (current !== this.authEpoch || this.getToken !== token) return null;
        this.setUserInfo(res);
        this.initPageCache(res);
        this.setSessionTimeout(false);
        try {
          const systemParams = await getSystemParams();
          if (current !== this.authEpoch || this.getToken !== token) return null;
          this.systemParams = systemParams;
        } catch (error) {
          console.warn('Failed to load system parameters');
        }
        return res;
      } catch (e: any) {
        // ✅ 3) token 过期/无效时：把状态清掉并回登录
        const status = e?.response?.status;
        if (status === 401 && current === this.authEpoch && this.getToken === token) {
          // 不要抛出错误去炸页面
          this.setToken(undefined);
          this.setSessionTimeout(true);
          this.setUserInfo(null);
          this.setAuthority(undefined);
          return null;
        }
        throw e;
      }
    },
    initPageCache(userInfo: UserInfo) {
      this.setPageCache('authority', userInfo.authority);
      this.setPageCache('tenantId', userInfo.tenantId.id);
      this.setPageCache('customerId', userInfo.customerId.id);
    },

    async getSystemParams() {
      if (!this.systemParams) {
        this.systemParams = await getSystemParams();
      }
      return this.systemParams;
    },

    // 设置后端存储的语言语言
    async changeUserLocale(locale: string) {
      let lang: LocaleType;
      if (localeList.map((item) => item.event.toString()).concat(locale)) {
        lang = locale as LocaleType;
      } else {
        lang = getLocale.value;
      }
      if (lang !== getLocale.value) {
        await changeLocale(lang as LocaleType);
      }
    },

    /**
     * @description: logout
     */
    async logout(goLogin = false) {
      const current = ++this.authEpoch;
      this.pendingMfa = undefined;
      if (this.getToken) {
        try {
          await logoutApi();
        } catch {
          console.log('注销Token失败');
        }
      }
      if (current !== this.authEpoch) return;
      this.setToken(undefined);
      this.setSessionTimeout(true);
      this.setUserInfo(null);
      this.setAuthority(undefined);
      goLogin && (await router.replace(PageEnum.BASE_LOGIN));
    },
    /**
     * @description: Confirm before logging out
     */
    async confirmLoginOut() {
      // const { createConfirm } = useMessage();
      // const { t } = useI18n();
      // createConfirm({
      //   iconType: 'warning',
      //   title: () => h('span', t('sys.app.logoutTip')),
      //   content: () => h('span', t('sys.app.logoutMessage')),
      //   onOk: async () => {
      await this.logout(true);
      //   },
      // });
    },
  },
});

// Global emit
export function useEmitter() {
  return useUserStore().emitter;
}

// Need to be used outside the setup
export function useUserStoreWithOut() {
  return useUserStore(store);
}
