import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
export function getOAuthTemplates() {
  return defHttp.get<any[]>({ url: '/api/oauth2/config/template' });
}
export function getOAuthClients(params: BasicQuery) {
  return defHttp.get<Page<any>>({ url: '/api/oauth2/client/infos', params });
}
export function getOAuthClient(id: string) {
  return defHttp.get<any>({ url: `/api/oauth2/client/${id}` });
}
export function saveOAuthClient(data: any) {
  return defHttp.postJson<any>({ url: '/api/oauth2/client', data });
}
export function deleteOAuthClient(id: string) {
  return defHttp.delete({ url: `/api/oauth2/client/${id}` });
}
export function getOAuthCallbackPath() {
  return defHttp.get<string>({ url: '/api/oauth2/loginProcessingUrl' });
}
export function getDomains(params: BasicQuery) {
  return defHttp.get<Page<any>>({ url: '/api/domain/infos', params });
}
export function getDomain(id: string) {
  return defHttp.get<any>({ url: `/api/domain/info/${id}` });
}
export function saveDomain(data: any, clients: string[]) {
  return defHttp.postJson<any>({
    url: `/api/domain?oauth2ClientIds=${clients.map(encodeURIComponent).join(',')}`,
    data,
  });
}
export function updateDomainClients(id: string, data: string[]) {
  return defHttp.put({ url: `/api/domain/${id}/oauth2Clients`, data, headers: { 'Content-Type': 'application/json' } });
}
export function deleteDomain(id: string) {
  return defHttp.delete({ url: `/api/domain/${id}` });
}
export function getPublicOAuthClients() {
  return defHttp.postJson<{ name: string; icon: string; url: string }[]>(
    { url: '/api/noauth/oauth2Clients?platform=WEB' },
    { withToken: false, errorMessageMode: 'none' },
  );
}
