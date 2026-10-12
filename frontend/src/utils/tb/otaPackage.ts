import { cloneDraft } from './ruleGraph';
export function otaInfoRequest(original: any, draft: any) {
  const data = { ...cloneDraft(original) };
  for (const key of ['title', 'version', 'tag', 'type', 'deviceProfileId']) data[key] = cloneDraft(draft[key]);
  data.additionalInfo = { ...data.additionalInfo, ...cloneDraft(draft.additionalInfo) };
  data.usesUrl = !!draft.isURL;
  data.url = data.usesUrl ? draft.url : null;
  for (const key of ['isURL', 'autoCheck', 'fileList', 'originFileObj']) delete data[key];
  return data;
}
