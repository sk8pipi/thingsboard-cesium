import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
import { cloneDraft } from '/@/utils/tb/ruleGraph';
import { PartialManagementSave } from '/@/utils/tb/managementErrors';
export const mobileApps = (params: BasicQuery, platformType?: string) =>
  defHttp.get<Page<any>>({ url: '/api/mobile/app', params: { ...params, sortProperty: 'pkgName', platformType } });
export const getMobileApp = (id: string) => defHttp.get<any>({ url: `/api/mobile/app/${id}` });
export const saveMobileApp = (data: any) => defHttp.postJson<any>({ url: '/api/mobile/app', data });
export const deleteMobileApp = (id: string) => defHttp.delete({ url: `/api/mobile/app/${id}` });
export const mobileBundles = (params: BasicQuery) =>
  defHttp.get<Page<any>>({ url: '/api/mobile/bundle/infos', params: { ...params, sortProperty: 'title' } });
export async function getMobileBundle(id: string) {
  const result: any = await defHttp.get({ url: `/api/mobile/bundle/info/${id}` });
  return { ...result, _oauth2ClientIds: (result.oauth2ClientInfos || []).map((c) => c.id.id) };
}
export async function saveMobileBundle(value: any) {
  const data = cloneDraft(value),
    clients = data._oauth2ClientIds || [],
    update = !!data.id;
  for (const key of [
    '_oauth2ClientIds',
    'oauth2ClientInfos',
    'androidPkg',
    'iosPkg',
    'androidPkgName',
    'iosPkgName',
    'qrCodeEnabled',
  ])
    delete data[key];
  const saved: any = await defHttp.postJson({
    url: '/api/mobile/bundle',
    params: update ? undefined : { oauth2ClientIds: clients.join(',') },
    data,
  });
  if (update) {
    try {
      await defHttp.put({
        url: `/api/mobile/bundle/${saved.id.id}/oauth2Clients`,
        data: clients,
        headers: { 'Content-Type': 'application/json' },
      });
    } catch {
      throw new PartialManagementSave(
        { ...value, ...saved, _oauth2ClientIds: clients },
        '应用包已保存，但OAuth2关联更新失败。此草稿已更新为已保存记录，可重试关联，或关闭后回读。',
      );
    }
  }
  return saved;
}
export const deleteMobileBundle = (id: string) => defHttp.delete({ url: `/api/mobile/bundle/${id}` });
export const qrSettings = () => defHttp.get<any>({ url: '/api/mobile/qr/settings' });
export const saveQrSettings = (data: any) => defHttp.postJson<any>({ url: '/api/mobile/qr/settings', data });
export async function mobileDeepLink() {
  const value: any = await defHttp.get({ url: '/api/mobile/qr/deepLink' });
  if (typeof value !== 'string') throw new Error('移动链接格式无效');
  return value.startsWith('"') ? JSON.parse(value) : value;
}
