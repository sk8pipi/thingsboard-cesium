import { defHttp } from '/@/utils/http/axios';
export interface ImportColumn {
  type: string;
  key?: string;
}
export interface BulkImportRequest {
  file: string;
  mapping: { columns: ImportColumn[]; delimiter: string; header: boolean; update: boolean };
}
export interface BulkImportResult {
  created: number;
  updated: number;
  errors: number;
  errorsList: string[];
}
export type ImportEntityKind = 'device' | 'asset' | 'edge';
export function bulkImport(kind: ImportEntityKind, data: BulkImportRequest) {
  return defHttp.postJson<BulkImportResult>({ url: `/api/${kind}/bulk_import`, data });
}
