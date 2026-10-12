export interface FieldSchema {
  label: string;
  kind?: 'text' | 'secret' | 'number' | 'boolean' | 'object' | 'list' | 'map' | 'scalar' | 'time' | 'function';
  options?: string[];
  fields?: Record<string, FieldSchema>;
  item?: FieldSchema;
  default?: any;
  optionsFor?: (parent: any) => string[];
  onChange?: (parent: any, value: any, previous: any) => void;
  required?: boolean;
  multiline?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
  pattern?: string;
  visible?: (parent: any) => boolean;
  secretWhen?: (parent: any) => boolean;
}
export type Schema = Record<string, FieldSchema>;
export function defaultFor(field: FieldSchema): any {
  if (field.default !== undefined) return JSON.parse(JSON.stringify(field.default));
  if (field.kind === 'object')
    return Object.fromEntries(
      Object.entries(field.fields || {})
        .filter(([, f]) => f.required)
        .map(([k, f]) => [k, defaultFor(f)]),
    );
  if (field.kind === 'list') return [];
  if (field.kind === 'map') return {};
  if (field.kind === 'boolean') return false;
  if (field.kind === 'number') return field.min || 0;
  return field.options?.[0] || '';
}
export function validateSchema(value: any, schema: Schema, prefix = ''): string[] {
  const errors: string[] = [];
  for (const [key, f] of Object.entries(schema)) {
    if (f.visible && !f.visible(value)) continue;
    const v = value?.[key];
    const label = prefix + f.label;
    if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
      if (f.required) errors.push(`${label}不能为空`);
      continue;
    }
    const options = f.optionsFor?.(value) || f.options;
    if (options && !options.includes(v)) errors.push(`${label}的值不受支持`);
    if (
      f.kind === 'number' &&
      (typeof v !== 'number' ||
        !Number.isFinite(v) ||
        (f.integer && !Number.isInteger(v)) ||
        (f.min !== undefined && v < f.min) ||
        (f.max !== undefined && v > f.max))
    )
      errors.push(`${label}数值无效`);
    if (f.pattern && !new RegExp(f.pattern).test(String(v))) errors.push(`${label}格式无效`);
    if (f.kind === 'object') errors.push(...validateSchema(v, f.fields || {}, `${label} / `));
    if (f.kind === 'list') {
      if (!Array.isArray(v)) errors.push(`${label}必须为列表`);
      else v.forEach((item, i) => errors.push(...validateSchema({ item }, { item: f.item! }, `${label}[${i + 1}] / `)));
    }
    if (f.kind === 'map') {
      if (typeof v !== 'object' || Array.isArray(v)) errors.push(`${label}必须为映射`);
      else
        Object.entries(v).forEach(([name, item]) =>
          errors.push(...validateSchema({ item }, { item: f.item! }, `${label}[${name}] / `)),
        );
    }
  }
  return errors;
}
