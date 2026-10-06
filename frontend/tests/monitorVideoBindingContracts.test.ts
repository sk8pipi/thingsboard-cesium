import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as vue from 'vue';
import { parse, compileScript } from '@vue/compiler-sfc';

const transpile = (source: string) =>
  ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;

// Exercise the real request hook; its non-GET params-to-body conversion caused the unbind regression.
const httpSource = fs.readFileSync(new URL('../src/utils/http/axios/index.ts', import.meta.url), 'utf8');
const httpAst = ts.createSourceFile('index.ts', httpSource, ts.ScriptTarget.Latest, true);
let beforeHookSource = '';
const visit = (node: ts.Node) => {
  if (ts.isPropertyAssignment(node) && node.name.getText(httpAst) === 'beforeRequestHook')
    beforeHookSource = node.initializer.getText(httpAst);
  ts.forEachChild(node, visit);
};
visit(httpAst);
assert.ok(beforeHookSource);
const hookContext = vm.createContext({
  RequestEnum: { GET: 'GET' },
  isString: (value: unknown) => typeof value === 'string',
  isEmpty: (value: any) => !value || Object.keys(value).length === 0,
});
const beforeRequest = vm.runInContext(
  transpile('const beforeRequest = ' + beforeHookSource + ';\nbeforeRequest;'),
  hookContext,
);
const requests: any[] = [];
const transport = (method: string) => async (config: any, options: any) => {
  const transformed = beforeRequest({ ...config, method }, { ...options, joinTime: false });
  requests.push(transformed);
};
const apiContext = vm.createContext({
  exports: {},
  URLSearchParams,
  require: (name: string) => {
    assert.equal(name, '/@/utils/http/axios');
    return { defHttp: { delete: transport('DELETE'), put: transport('PUT'), postJson: transport('POST') } };
  },
});
vm.runInContext(transpile(fs.readFileSync(new URL('../src/api/tb/video.ts', import.meta.url), 'utf8')), apiContext);
await apiContext.exports.deleteManagedVideoBinding('device/one', { id: 'binding-id', updatedTime: 123 });
const deletion = requests.at(-1);
const url = new URL(deletion.url, 'http://test');
assert.equal(url.pathname, '/api/video/devices/device%2Fone/video-management');
assert.equal(url.searchParams.get('expectedBindingId'), 'binding-id');
assert.equal(url.searchParams.get('expectedUpdatedTime'), '123');
assert.equal(deletion.data, undefined, 'unbind revision stays in query after the actual HTTP hook');
await apiContext.exports.previewVideoSource('device', {
  sourceId: 7,
  app: 'live',
  stream: 'safe',
  url: 'must-not-be-forwarded',
});
assert.deepEqual(JSON.parse(JSON.stringify(requests.at(-1).data)), { sourceId: 7, app: 'live', stream: 'safe' });
await apiContext.exports.stopVideoPlayback('device', { sessionId: 'live-lease' });
assert.equal(requests.at(-1).url, '/api/video/cameras/device/stop');
assert.equal(requests.at(-1).data.sessionId, 'live-lease');

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const infos = new Map<string, ReturnType<typeof deferred<any>>>();
const profiles = new Map<string, ReturnType<typeof deferred<any>>>();
const device = (id: string) => ({ id: { id }, name: id, deviceProfileId: { id: 'profile-' + id } });
const queriedCredentials: string[] = [];
let callback: (data: any) => Promise<void>;
let state: any;
const detailSource = fs.readFileSync(new URL('../src/views/tb/device/detail.vue', import.meta.url), 'utf8');
const detail = compileScript(parse(detailSource).descriptor, { id: 'drawer-race-test' });
const tabs = Object.fromEntries(
  ['DETAIL', 'TELEMETRY', 'TOPIC', 'RPC', 'CALCULATED', 'EVENT', 'RELATION', 'AUDIT_LOG', 'ALARM'].map((key) => [
    key,
    { key },
  ]),
);
const detailContext = vm.createContext({
  exports: {},
  console,
  require: (name: string) => {
    if (name === 'vue') return vue;
    if (name === '/@/components/Drawer')
      return {
        useDrawerInner: (handler: typeof callback) => {
          callback = handler;
          return [() => undefined, { setDrawerProps() {}, closeDrawer() {} }];
        },
      };
    if (name === '/@/components/Description') return { useDescription: () => [() => undefined, { setDescProps() {} }] };
    if (name === '/@/api/tb/device')
      return {
        getDeviceInfoById: (id: string) => infos.get(id)?.promise || Promise.resolve(device(id)),
        getDeviceCredentialsByDeviceId: async (id: string) => {
          queriedCredentials.push(id);
          return { fixtureOwner: id };
        },
      };
    if (name === '/@/api/tb/deviceProfile')
      return {
        getDeviceProfileById: (id: string) =>
          profiles.get(id)?.promise || Promise.resolve({ profileData: { systemType: 'MONITOR' } }),
      };
    if (name === '/@/hooks/web/useI18n') return { useI18n: () => ({ t: (text: string) => text }) };
    if (name === '/@/hooks/web/useMessage') return { useMessage: () => ({ showMessage() {} }) };
    if (name === '/@/hooks/web/usePermission') return { usePermission: () => ({ hasPermission: () => true }) };
    if (name === '/@/store/modules/user') return { useUserStore: () => ({}) };
    if (name === '/@/router') return { router: { currentRoute: vue.ref({ meta: {} }) } };
    if (name === '/@/enums/detailTabEnum') return { DetailTabItemEnum: tabs };
    if (name === '/@/enums/authorityEnum') return { Authority: { TENANT_ADMIN: 'TENANT_ADMIN' } };
    return {};
  },
});
vm.runInContext(transpile(detail.content), detailContext);
const component = detailContext.exports.default;
const renderer = vue.createRenderer<any, any>({
  patchProp() {},
  insert(child, parent) {
    parent.children.push(child);
  },
  remove() {},
  createElement: () => ({ children: [] }),
  createText: () => ({ children: [] }),
  createComment: () => ({ children: [] }),
  setText() {},
  setElementText() {},
  parentNode: () => null,
  nextSibling: () => null,
});
const app = renderer.createApp({
  ...component,
  setup(props: any, setupContext: any) {
    state = component.setup(props, setupContext);
    return () => null;
  },
});
app.mount({ children: [] });
const flush = async () => {
  for (let i = 0; i < 8; i++) await vue.nextTick();
};
const slowA = deferred<any>();
infos.set('A', slowA);
state.onDrawerOpenChange(true);
const loadA = callback!({ id: { id: 'A' } });
await flush();
state.onDrawerOpenChange(false);
state.onDrawerOpenChange(true);
await callback!({ id: { id: 'B' } });
slowA.resolve(device('A'));
await loadA;
assert.equal(state.record.value.id.id, 'B');
assert.equal(state.credentials.value.fixtureOwner, 'B');
assert.equal(state.isMonitor.value, true);
assert.deepEqual(queriedCredentials, ['B'], 'late A does not request or expose its credentials');

const slowProfile = deferred<any>();
profiles.set('profile-C', slowProfile);
const loadC = callback!({ id: { id: 'C' } });
await flush();
await callback!({ id: { id: 'D' } });
slowProfile.resolve({ profileData: {} });
await loadC;
assert.equal(state.record.value.id.id, 'D');
assert.equal(state.credentials.value.fixtureOwner, 'D');
assert.equal(state.isMonitor.value, true, 'late profile cannot overwrite the new device role');
const afterUnmount = deferred<any>();
infos.set('E', afterUnmount);
const loadE = callback!({ id: { id: 'E' } });
await flush();
app.unmount();
afterUnmount.resolve(device('E'));
await loadE;
assert.equal(queriedCredentials.includes('E'), false, 'unmount invalidates pending device reads');
console.log('actual HTTP unbind query, safe preview payload and device/profile/unmount race contracts passed');
