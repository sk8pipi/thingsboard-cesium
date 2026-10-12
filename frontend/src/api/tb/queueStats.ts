import { defHttp } from '/@/utils/http/axios';
import type { BasicQuery, Page } from '../model/baseModel';
export const queueStatistics = (params: BasicQuery) => defHttp.get<Page<any>>({ url: '/api/queueStats', params });
