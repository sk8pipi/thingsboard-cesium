import type { ImportColumn, ImportEntityKind } from '../../api/tb/bulkImport';

export const commonImportColumns = ['NAME', 'TYPE', 'LABEL', 'DESCRIPTION', 'SERVER_ATTRIBUTE', 'TIMESERIES'];
export const edgeImportColumns = [...commonImportColumns, 'ROUTING_KEY', 'SECRET'];
export const importColumnsFor = (kind: ImportEntityKind) =>
  kind === 'device' ? deviceImportColumns : kind === 'edge' ? edgeImportColumns : commonImportColumns;
export const deviceImportColumns = [
  ...commonImportColumns,
  'SHARED_ATTRIBUTE',
  'IS_GATEWAY',
  'ACCESS_TOKEN',
  'X509',
  'MQTT_CLIENT_ID',
  'MQTT_USER_NAME',
  'MQTT_PASSWORD',
  'LWM2M_CLIENT_ENDPOINT',
  'LWM2M_CLIENT_SECURITY_CONFIG_MODE',
  'LWM2M_CLIENT_IDENTITY',
  'LWM2M_CLIENT_KEY',
  'LWM2M_CLIENT_CERT',
  'LWM2M_BOOTSTRAP_SERVER_SECURITY_MODE',
  'LWM2M_BOOTSTRAP_SERVER_PUBLIC_KEY_OR_ID',
  'LWM2M_BOOTSTRAP_SERVER_SECRET_KEY',
  'LWM2M_SERVER_SECURITY_MODE',
  'LWM2M_SERVER_CLIENT_PUBLIC_KEY_OR_ID',
  'LWM2M_SERVER_CLIENT_SECRET_KEY',
  'SNMP_HOST',
  'SNMP_PORT',
  'SNMP_VERSION',
  'SNMP_COMMUNITY_STRING',
];
export const isKvColumn = (type: string) => ['SERVER_ATTRIBUTE', 'SHARED_ATTRIBUTE', 'TIMESERIES'].includes(type);
export const isCredentialColumn = (type: string) =>
  !commonImportColumns.includes(type) && !['SHARED_ATTRIBUTE', 'IS_GATEWAY'].includes(type);

/** RFC 4180 quoted fields, CRLF, embedded newlines and BOM. Values remain strings. */
export function parseImportCsv(text: string, delimiter: string): string[][] {
  if (![',', ';', '|', '\t'].includes(delimiter)) throw new Error('请选择支持的分隔符');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  let closed = false;
  const source = text.replace(/^\uFEFF/, '');
  const endCell = () => {
    row.push(cell);
    cell = '';
    closed = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += ch;
    } else if (ch === delimiter) endCell();
    else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && source[i + 1] === '\n') i++;
      endRow();
    } else if (ch === '"' && cell === '' && !closed) quoted = true;
    else {
      if (closed || ch === '"') throw new Error('CSV 引号格式不正确');
      cell += ch;
    }
  }
  if (quoted) throw new Error('CSV 引号没有闭合');
  if (cell || row.length) endRow();
  if (!rows.length) throw new Error('CSV 没有数据');
  if (rows.some((r) => r.length !== rows[0].length)) throw new Error('CSV 各行列数不一致');
  return rows;
}
export function validateImport(columns: ImportColumn[], rows: string[][], kind: ImportEntityKind) {
  const allowed = importColumnsFor(kind);
  if (!rows.length) throw new Error('CSV 没有数据行');
  if (columns.length !== rows[0].length) throw new Error('列映射与 CSV 不匹配');
  for (const required of kind === 'edge' ? ['NAME', 'TYPE', 'ROUTING_KEY', 'SECRET'] : ['NAME', 'TYPE']) {
    if (columns.filter((c) => c.type === required).length !== 1)
      throw new Error(kind === 'edge' ? `${required} 必须映射一次` : '名称 NAME 和配置 TYPE 必须各映射一次');
    const index = columns.findIndex((c) => c.type === required);
    if (rows.some((r) => !r[index]?.trim())) throw new Error(`${required} 不能为空`);
  }
  const keys = new Set<string>();
  for (const c of columns) {
    if (!allowed.includes(c.type)) throw new Error('不支持的列类型');
    if (isKvColumn(c.type) && !c.key?.trim()) throw new Error('属性和遥测列需要填写键名');
    const identity = isKvColumn(c.type) ? `${c.type}:${c.key?.trim()}` : c.type;
    if (keys.has(identity)) throw new Error('列映射重复');
    keys.add(identity);
  }
}
export function redactImportError(error: string, rows: string[][], columns: ImportColumn[]) {
  let safe = error;
  columns.forEach((c, i) => {
    if (isCredentialColumn(c.type))
      rows.forEach((r) => {
        if (r[i]) safe = safe.split(r[i]).join('[已隐藏凭证]');
      });
  });
  return safe;
}
