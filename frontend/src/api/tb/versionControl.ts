import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
const root = '/api/entities/vc';
export const vcBranches = () => defHttp.get<any[]>({ url: root + '/branches' });
export const vcVersions = (params: BasicQuery, branch: string, type?: string, externalId?: string) =>
  defHttp.get<Page<any>>({
    url: root + '/version' + (type ? '/' + type + (externalId ? '/' + externalId : '') : ''),
    params: { ...params, branch },
  });
export const vcEntities = (version: string, type?: string) =>
  defHttp.get<any[]>({ url: root + '/entity/' + (type ? type + '/' : '') + encodeURIComponent(version) });
export const vcEntityInfo = (version: string, type: string, id: string) =>
  defHttp.get<any>({ url: `${root}/info/${encodeURIComponent(version)}/${type}/${id}` });
export const vcDiff = (version: string, type: string, id: string) =>
  defHttp.get<any>({ url: `${root}/diff/${type}/${id}`, params: { versionId: version } });
export const vcCreate = (data: any) => defHttp.postJson<string>({ url: root + '/version', data });
export const vcRestore = (data: any) => defHttp.postJson<string>({ url: root + '/entity', data });
export const vcStatus = (id: string, restore: boolean) =>
  defHttp.get<any>({ url: `${root}/${restore ? 'entity' : 'version'}/${id}/status` });
export const repositorySettings = () => defHttp.get<any>({ url: '/api/admin/repositorySettings' });
export const repositoryInfo = () =>
  defHttp.get<{ configured: boolean; readOnly: boolean }>({ url: '/api/admin/repositorySettings/info' });
export const saveRepository = (data: any) => defHttp.postJson<any>({ url: '/api/admin/repositorySettings', data });
export const checkRepository = (data: any) =>
  defHttp.postJson<any>({ url: '/api/admin/repositorySettings/checkAccess', data });
export const deleteRepository = () => defHttp.delete({ url: '/api/admin/repositorySettings' });
export const autoCommitSettings = () => defHttp.get<any>({ url: '/api/admin/autoCommitSettings' });
export const autoCommitSettingsExists = () => defHttp.get<boolean>({ url: '/api/admin/autoCommitSettings/exists' });
export const saveAutoCommit = (data: any) => defHttp.postJson<any>({ url: '/api/admin/autoCommitSettings', data });
export const deleteAutoCommit = () => defHttp.delete({ url: '/api/admin/autoCommitSettings' });
