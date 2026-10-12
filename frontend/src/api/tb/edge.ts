import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
export type EdgeRecord = Record<string, any>;
export const edgesEnabled = () => defHttp.get<boolean>({ url: '/api/edges/enabled' });
export const edgeList = (params: BasicQuery, customerId?: string) =>
  defHttp.get<Page<EdgeRecord>>({
    url: customerId ? `/api/customer/${customerId}/edgeInfos` : '/api/tenant/edgeInfos',
    params,
  });
export const getEdge = (id: string) => defHttp.get<EdgeRecord>({ url: `/api/edge/${id}` });
export const saveEdge = (data: EdgeRecord) => defHttp.postJson<EdgeRecord>({ url: '/api/edge', data });
export const deleteEdge = (id: string) => defHttp.delete({ url: `/api/edge/${id}` });
export const syncEdge = (id: string) => defHttp.post({ url: `/api/edge/sync/${id}` });
export const missingEdgeChains = (id: string) =>
  defHttp.get<string>({ url: `/api/edge/missingToRelatedRuleChains/${id}` });
export const assignEdgeCustomer = (id: string, customerId?: string) =>
  customerId
    ? defHttp.post({ url: `/api/customer/${customerId}/edge/${id}` })
    : defHttp.delete({ url: `/api/customer/edge/${id}` });
export const makeEdgePublic = (id: string) => defHttp.post({ url: `/api/customer/public/edge/${id}` });
export const edgeInstructions = (idOrVersion: string, method: string, upgrade = false) =>
  defHttp.get<{ instructions: string }>({
    url: `/api/edge/instructions/${upgrade ? 'upgrade' : 'install'}/${encodeURIComponent(idOrVersion)}/${method}`,
  });
export const edgeUpgradeAvailable = (id: string) => defHttp.get<boolean>({ url: `/api/edge/${id}/upgrade/available` });
export const edgeEvents = (id: string, params: BasicQuery) =>
  defHttp.get<Page<any>>({ url: `/api/edge/${id}/events`, params });
export const edgeDashboards = (id: string, params: BasicQuery) =>
  defHttp.get<Page<any>>({ url: `/api/edge/${id}/dashboards`, params });
export const edgeRuleChains = (id: string, params: BasicQuery) =>
  defHttp.get<Page<any>>({ url: `/api/edge/${id}/ruleChains`, params });
export const assignDashboardEdge = (id: string, dashboardId: string, assign: boolean) => {
  const config = { url: `/api/edge/${id}/dashboard/${dashboardId}` };
  return assign ? defHttp.post(config) : defHttp.delete(config);
};
export const edgeRootChain = (id: string, ruleChainId: string) =>
  defHttp.post({ url: `/api/edge/${id}/${ruleChainId}/root` });
