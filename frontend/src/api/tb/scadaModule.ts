import { defHttp } from '/@/utils/http/axios';
export function scadaModulePath(link: string) {
  const path = link.replace(/^tb-resource;/, '');
  const match = /^\/api\/resource\/js_module\/(tenant|system)\/([^/?#]+)$/.exec(path);
  if (!match) throw new Error('仅允许当前平台的JS_MODULE资源，不允许外部脚本URL');
  const key = decodeURIComponent(match[2]);
  if (/[\\/\u0000-\u001f]/.test(key) || ['.', '..'].includes(key)) throw new Error('脚本资源键无效');
  return `/api/resource/js_module/${match[1]}/${encodeURIComponent(key)}`;
}
export async function scadaModules(fn: any) {
  const entries = Object.entries(fn?.modules || {});
  if (entries.length > 16) throw new Error('单函数最多16个脚本资源');
  return Object.fromEntries(
    await Promise.all(
      entries.map(async ([alias, link]) => {
        if (
          !/^[A-Za-z_$][\w$]*$/.test(alias) ||
          ['ctx', 'data', 'value', 'svg', 'element', 'event'].includes(alias) ||
          typeof link !== 'string'
        )
          throw new Error('模块别名或链接无效');
        const text = await defHttp.get<string>(
          { url: scadaModulePath(link), responseType: 'text', timeout: 10000 },
          { errorMessageMode: 'none' },
        );
        if (typeof text !== 'string' || text.length > 128000) throw new Error('脚本资源须为128KB以内文本');
        return [alias, text];
      }),
    ),
  );
}
