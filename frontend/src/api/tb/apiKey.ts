import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
export interface ApiKeyInfo {
  id?: { id: string; entityType: string };
  userId: { id: string; entityType: string };
  description: string;
  expirationTime: number;
  enabled: boolean;
  expired?: boolean;
  createdTime?: number;
}
export function getUserApiKeys(userId: string, params: BasicQuery) {
  return defHttp.get<Page<ApiKeyInfo>>({ url: `/api/apiKeys/${userId}`, params });
}
export function saveApiKey(data: ApiKeyInfo) {
  return defHttp.postJson<ApiKeyInfo & { value: string }>({ url: '/api/apiKey', data });
}
export function deleteApiKey(id: string) {
  return defHttp.delete({ url: `/api/apiKey/${id}` });
}
function infoOnly(value: any): ApiKeyInfo {
  const { value: _secret, ...info } = value;
  return info;
}
export function enableApiKey(id: string, enabled: boolean) {
  return defHttp.put<ApiKeyInfo>({ url: `/api/apiKey/${id}/enabled/${enabled}` }).then(infoOnly);
}
export function updateApiKeyDescription(id: string, description: string) {
  return defHttp
    .put<ApiKeyInfo>({
      url: `/api/apiKey/${id}/description`,
      data: description,
      headers: { 'Content-Type': 'text/plain' },
    })
    .then(infoOnly);
}
