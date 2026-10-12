const pending = new WeakMap<object, boolean>();
export function pendingObjectDraft(value: any, dirty: boolean) {
  if (value && typeof value === 'object') {
    if (dirty) pending.set(value, true);
    else pending.delete(value);
  }
}
export function validateObjectDraft(...values: any[]) {
  const seen = new Set<object>();
  function visit(value: any) {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    if (pending.has(value)) throw new Error('完整JSON编辑尚未应用，请先点击“应用JSON到草稿”或切回字段编辑');
    for (const child of Object.values(value)) visit(child);
  }
  values.forEach(visit);
}
