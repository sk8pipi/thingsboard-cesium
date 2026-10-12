import type { Schema, FieldSchema } from './schema';
export function inferField(value: any, key: string): FieldSchema {
  const label = key;
  if (Array.isArray(value)) return { label, kind: 'list', item: inferField(value[0] ?? '', 'item') };
  if (value && typeof value === 'object') return { label, kind: 'object', fields: inferSchema(value) };
  if (/password|secret|token|private.?key|credentials|certificate|certFile|api.?key|authorization/i.test(key))
    return { label, kind: 'secret', multiline: true };
  return { label, kind: typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'text' };
}
export const inferSchema = (value: any): Schema =>
  Object.fromEntries(Object.entries(value || {}).map(([k, v]) => [k, inferField(v, k)]));
