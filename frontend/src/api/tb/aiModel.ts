import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
export interface AiModel extends Record<string, any> {
  name: string;
  modelType: 'CHAT';
  configuration: { provider: string; providerConfig: Record<string, any>; modelId: string; [key: string]: any };
}
export const aiModels = (params: BasicQuery) => defHttp.get<Page<AiModel>>({ url: '/api/ai/model', params });
export const getAiModel = (id: string) => defHttp.get<AiModel>({ url: `/api/ai/model/${id}` });
export const saveAiModel = (data: AiModel) => defHttp.postJson<AiModel>({ url: '/api/ai/model', data });
export const deleteAiModel = (id: string) => defHttp.delete({ url: `/api/ai/model/${id}` });
export const testAiModel = (data: any) =>
  defHttp.postJson<{ status: string; text?: string; errorDetails?: string }>({ url: '/api/ai/model/chat', data });
