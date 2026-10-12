import type { Schema } from './schema';
import { validateSchema } from './schema';
export const mobileDefaultIds = [
  'HOME',
  'ALARMS',
  'DEVICES',
  'CUSTOMERS',
  'ASSETS',
  'AUDIT_LOGS',
  'NOTIFICATIONS',
  'DEVICE_LIST',
  'DASHBOARDS',
];
export const defaultMobilePages = () =>
  mobileDefaultIds.map((id) => ({ type: 'DEFAULT', id, visible: !['DEVICE_LIST', 'DASHBOARDS'].includes(id) }));
export function mobileAppSchema(v: any): Schema {
  return {
    pkgName: { label: '应用包名', required: true },
    title: { label: '应用名称' },
    appSecret: { label: '应用密钥', kind: 'secret', required: true },
    ...(!v.id ? { platformType: { label: '平台', options: ['ANDROID', 'IOS'], required: true } } : {}),
    status: { label: '发行状态', options: ['DRAFT', 'PUBLISHED', 'DEPRECATED', 'SUSPENDED'], required: true },
    versionInfo: {
      label: '版本与发行说明',
      kind: 'object',
      fields: {
        minVersion: { label: '最低版本' },
        latestVersion: { label: '最新版本' },
        minVersionReleaseNotes: { label: '最低版本发行说明' },
        latestVersionReleaseNotes: { label: '最新版本发行说明' },
      },
    },
    storeInfo: {
      label: '应用商店',
      kind: 'object',
      required: v.status === 'PUBLISHED',
      fields: {
        storeLink: { label: '商店链接', required: v.status === 'PUBLISHED' },
        ...(v.platformType === 'ANDROID'
          ? { sha256CertFingerprints: { label: 'SHA256证书指纹（冒号分隔）', required: v.status === 'PUBLISHED' } }
          : { appId: { label: 'Apple应用ID（团队ID.包名）', required: v.status === 'PUBLISHED' } }),
      },
    },
  };
}
export function validateMobileApp(v: any) {
  if (v.pkgName?.length > 255 || v.title?.length > 255) throw new Error('包名和名称最多255字符');
  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(v.pkgName))
    throw new Error('应用包名须为点分隔的合法标识符');
  try {
    if (
      typeof v.appSecret !== 'string' ||
      /\s/.test(v.appSecret) ||
      v.appSecret.length > 2048 ||
      atob(v.appSecret).length < 64
    )
      throw new Error();
  } catch {
    throw new Error('应用密钥须为合法Base64，解码至少64字节，最多2048字符');
  }
  for (const key of ['minVersion', 'latestVersion'])
    if (
      v.versionInfo?.[key] &&
      (v.versionInfo[key].length > 20 ||
        !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(v.versionInfo[key]))
    )
      throw new Error('版本须为语义版本，最多20字符');
  for (const key of ['minVersionReleaseNotes', 'latestVersionReleaseNotes'])
    if (v.versionInfo?.[key]?.length > 40000) throw new Error('发行说明最多40000字符');
  const store = v.storeInfo || {};
  if (
    v.platformType === 'ANDROID' &&
    store.sha256CertFingerprints &&
    !/^(?:[0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(store.sha256CertFingerprints)
  )
    throw new Error('SHA256指纹须为32字节、冒号分隔');
  if (v.platformType === 'IOS' && store.appId && !/^[A-Z0-9]{10}\.[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/.test(store.appId))
    throw new Error('Apple应用ID应为10位团队ID.包名');
  if (store.storeLink) {
    const pattern =
      v.platformType === 'ANDROID'
        ? /^https?:\/\/play\.google\.com\/store\/apps\/details\?id=[a-zA-Z0-9._]+(?:&[a-zA-Z0-9._-]+=[a-zA-Z0-9._%-]*)*$/
        : /^https?:\/\/apps\.apple\.com\/[a-z]{2}\/app\/[\w-]+\/id\d{7,10}(?:\?[^\s]*)?$/;
    if (!pattern.test(store.storeLink))
      throw new Error('商店链接须为对应平台的 Google Play 或 Apple App Store 应用地址');
  }
}
export const mobilePageSchema: Schema = {
  type: { label: '页面类型', options: ['DEFAULT', 'DASHBOARD', 'WEB_VIEW', 'CUSTOM'], required: true },
  visible: { label: '显示', kind: 'boolean' },
  label: { label: '名称', required: true, visible: (v) => v.type !== 'DEFAULT' },
  icon: { label: '图标' },
  id: { label: '默认页面', options: mobileDefaultIds, required: true, visible: (v) => v.type === 'DEFAULT' },
  dashboardId: {
    label: '仪表盘UUID',
    required: true,
    pattern: '^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$',
    visible: (v) => v.type === 'DASHBOARD',
  },
  url: { label: '网页URL', required: true, visible: (v) => v.type === 'WEB_VIEW' },
  path: { label: '移动应用路由', required: true, visible: (v) => v.type === 'CUSTOM' },
};
export function validateMobilePage(page: any) {
  const errors = validateSchema(page, mobilePageSchema);
  if (errors.length) throw new Error(errors[0]);
  if (page.type !== 'DEFAULT' && page.label.length > 255) throw new Error('页面名称最多255字符');
  if (page.type === 'CUSTOM' && !/^\/[\w\-._~:/?#[\]@!$&'()*+,;=%]*$/.test(page.path))
    throw new Error('自定义路由须以 / 开始且包含合法路由字符');
  if (page.type === 'WEB_VIEW') {
    const raw = String(page.url);
    const nativeWebUrl =
      /^(https?:\/\/)?(localhost|([\p{L}\p{M}\w-]+\.)+[\p{L}\p{M}\w-]+)(:\d+)?(\/[\w\-._~:/?#[\]@!$&'()*+,;=%\p{L}\p{N}]*)?$/u;
    if (!nativeWebUrl.test(raw)) throw new Error('网页须为HTTP(S)地址或无协议域名');
    const url = new URL(/^https?:\/\//.test(raw) ? raw : 'https://' + raw);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password)
      throw new Error('网页须为HTTP(S)地址或无协议域名');
  }
}
export function mobileConfiguration(bundle: any, android: any, ios: any, origin: string) {
  const url = new URL(origin),
    settings: any = {
      thingsboardApiEndpoint: url.origin,
      appLinksUrlHost: url.host,
      appLinksUrlScheme: url.protocol.slice(0, -1),
    };
  if (android)
    Object.assign(settings, {
      androidApplicationId: android.pkgName,
      androidApplicationName: android.title || bundle.title,
      thingsboardOAuth2CallbackUrlScheme: android.pkgName + '.auth',
      thingsboardAndroidAppSecret: android.appSecret,
    });
  if (ios)
    Object.assign(settings, {
      iosApplicationId: ios.pkgName,
      iosApplicationName: ios.title || bundle.title,
      thingsboardIosAppSecret: ios.appSecret,
    });
  return settings;
}
