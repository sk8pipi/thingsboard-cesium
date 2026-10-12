import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import dayjs from 'dayjs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { edgeImportColumns, validateImport, redactImportError } from '../src/utils/tb/bulkImport';
import { samples } from '../src/utils/tb/managementTelemetry';

const id = '11111111-1111-1111-1111-111111111111';
const columns = ['NAME', 'TYPE', 'ROUTING_KEY', 'SECRET'].map((type) => ({ type }));
const rows = [['edge-01', 'default', 'routing-sensitive', 'secret-sensitive']];
assert.doesNotThrow(() => validateImport(columns, rows, 'edge'));
assert(!edgeImportColumns.includes('SHARED_ATTRIBUTE'));
for (const required of ['ROUTING_KEY', 'SECRET']) {
  assert.throws(
    () =>
      validateImport(
        columns.filter((c) => c.type !== required),
        [['edge', 'default', 'x']],
        'edge',
      ),
    new RegExp(required),
  );
  assert.throws(
    () => validateImport(columns, [rows[0].map((v, i) => (columns[i].type === required ? '' : v))], 'edge'),
    new RegExp(required),
  );
}
assert.throws(
  () => validateImport([...columns, { type: 'SHARED_ATTRIBUTE', key: 'x' }], [[...rows[0], 'x']], 'edge'),
  /不支持/,
);
assert(!redactImportError('routing-sensitive secret-sensitive', rows, columns).includes('sensitive'));

function execute(source: string, bindings: any = {}) {
  const context: any = { exports: {}, ...bindings };
  vm.runInNewContext(
    ts.transpileModule(source.replace(/^\s*import[\s\S]*?;\r?\n/gm, ''), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context;
}
const requests: any[] = [];
const bulk = execute(fs.readFileSync('src/api/tb/bulkImport.ts', 'utf8'), {
  defHttp: {
    postJson: async (config: any) => {
      requests.push(config);
      return {};
    },
  },
}).exports;
await bulk.bulkImport('edge', { file: 'csv', mapping: { columns, delimiter: ',', header: true, update: false } });
assert.equal(requests[0].url, '/api/edge/bulk_import');
const eventApi = execute(fs.readFileSync('src/views/tb/edge/eventContent.ts', 'utf8'), {
  defHttp: {
    get: async (config: any) => {
      requests.push(config);
      return { name: 'edge', secret: 'sensitive', additionalInfo: { password: 'sensitive' } };
    },
  },
}).exports;
for (const event of [
  { type: 'ADMIN_SETTINGS', action: 'UPDATED' },
  { type: 'EDGE', action: 'DELETED' },
]) {
  assert.equal(eventApi.edgeEventHasContent(event), false);
  await assert.rejects(eventApi.readEdgeEventContent(event));
}
const count = requests.length;
const credentials = await eventApi.readEdgeEventContent({
  type: 'DEVICE',
  action: 'CREDENTIALS_UPDATED',
  body: { arbitrary: 'sensitive' },
});
assert(!JSON.stringify(credentials).includes('sensitive'));
assert.equal(requests.length, count, '凭证事件不请求设备凭证接口');
const body = await eventApi.readEdgeEventContent({
  type: 'EDGE',
  action: 'ATTRIBUTES_UPDATED',
  body: JSON.stringify([
    { key: 'password', value: 'sensitive' },
    { key: 'temperature', value: 12 },
  ]),
});
assert(!JSON.stringify(body).includes('sensitive'));
assert.equal(body.content[1].value, 12);
const metadata = await eventApi.readEdgeEventContent({ type: 'RULE_CHAIN_METADATA', action: 'UPDATED', entityId: id });
assert.equal(requests.at(-1).url, `/api/ruleChain/${id}/metadata`);
assert(metadata.source.includes('当前实体'));
assert(!JSON.stringify(metadata).includes('sensitive'));
await assert.rejects(eventApi.readEdgeEventContent({ type: 'EDGE', action: 'UPDATED', entityId: '../bad' }));
const raw = await eventApi.readEdgeEventContent({ type: 'RELATION', action: 'UPDATED', body: 'raw-sensitive' });
assert(!JSON.stringify(raw).includes('raw-sensitive'));

function deferred() {
  let resolve!: (value?: any) => void;
  const promise = new Promise<any>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function component(file: string, names: string[], bindings: any) {
  const descriptor = parse(fs.readFileSync(file, 'utf8')).descriptor;
  const hooks: any = { watches: [], unmount: [] };
  const context = execute(descriptor.scriptSetup!.content + `\nexports.handlers = { ${names.join(',')} };`, {
    ref: (value: any) => ({ value }),
    computed: (getter: any) => ({
      get value() {
        return getter();
      },
    }),
    watch: (_source: any, handler: any) => hooks.watches.push(handler),
    onBeforeUnmount: (handler: any) => hooks.unmount.push(handler),
    dayjs,
    DatePicker: { RangePicker: {} },
    EntityType: { EDGE: 'EDGE' },
    Scope: { SERVER_SCOPE: 'SERVER_SCOPE' },
    samples,
    ...bindings,
  });
  return { handlers: context.exports.handlers, hooks };
}
const writes: any[] = [];
const saving = deferred();
let attrs: any = Promise.resolve([{ key: 'state', value: 'normal', lastUpdateTs: 1 }]);
const telemetry = component(
  'src/views/tb/edge/telemetry.vue',
  [
    'scope',
    'rows',
    'key',
    'value',
    'valueType',
    'busy',
    'editorOpen',
    'edit',
    'save',
    'closeEditor',
    'load',
    'formError',
  ],
  {
    defineProps: () => ({ id, admin: true }),
    getAttributesByScope: async (entity: any, scope: string) => {
      assert.equal(entity.entityType, 'EDGE');
      assert.equal(scope, 'SERVER_SCOPE');
      return attrs;
    },
    getLatestTimeseries: async () => ({ temperature: [{ ts: 9, value: 20 }] }),
    saveEntityAttributesV1: (entity: any, scope: any, data: any) => {
      writes.push({ entity, scope, data });
      return saving.promise;
    },
  },
);
const t = telemetry.handlers;
assert.equal(t.scope.value, 'SERVER_SCOPE');
t.edit();
t.key.value = 'enabled';
t.valueType.value = 'BOOLEAN';
t.value.value = 'false';
const firstSave = t.save();
await t.save();
assert.equal(writes.length, 1);
assert.equal(writes[0].data.enabled, false);
assert.equal(t.busy.value, true);
t.closeEditor();
assert.equal(t.editorOpen.value, true);
saving.resolve();
await firstSave;
assert.equal(t.editorOpen.value, false);
assert.equal(t.value.value, '');
t.edit();
t.key.value = '__proto__';
t.value.value = 'x';
await t.save();
assert.equal(writes.length, 1);
const old = deferred();
attrs = old.promise;
const late = t.load();
t.scope.value = 'LATEST_TELEMETRY';
await t.load();
old.resolve([{ key: 'stale', value: 'old' }]);
await late;
assert.equal(t.rows.value[0].key, 'temperature', '旧scope响应不能覆盖新的遥测');
const readonly = component('src/views/tb/edge/telemetry.vue', ['key', 'value', 'save'], {
  defineProps: () => ({ id, admin: false }),
}).handlers;
readonly.key.value = 'test';
readonly.value.value = 'test';
await readonly.save();
assert.equal(writes.length, 1);

const detailResult = deferred();
const eventView = component(
  'src/views/tb/edge/events.vue',
  ['showContent', 'closeDetail', 'detailContent', 'detailOpen', 'detailLoading'],
  {
    defineProps: () => ({ id }),
    edgeEventHasContent: eventApi.edgeEventHasContent,
    readEdgeEventContent: () => detailResult.promise,
  },
).handlers;
const showing = eventView.showContent({ type: 'EDGE', action: 'UPDATED' });
eventView.closeDetail();
detailResult.resolve({ source: 'late', content: { name: 'stale' } });
await showing;
assert.equal(eventView.detailOpen.value, false);
assert.equal(eventView.detailContent.value, '');
assert.equal(eventView.detailLoading.value, false);

for (const file of ['detail.vue', 'index.vue', 'resources.vue', 'telemetry.vue', 'events.vue']) {
  const filename = `src/views/tb/edge/${file}`;
  const { descriptor, errors } = parse(fs.readFileSync(filename, 'utf8'), { filename });
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: filename });
  const template = compileTemplate({
    source: descriptor.template!.content,
    filename,
    id: filename,
    compilerOptions: { bindingMetadata: script.bindings },
  });
  assert.deepEqual(template.errors, [], filename);
}
console.log('Edge 管理：CSV 契约与脱敏、下行详情、服务器属性保存锁、scope/详情迟到响应及5组件编译通过');
