import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as vue from 'vue';
import { parse, compileScript } from '@vue/compiler-sfc';
import { createVideoBindingPreview } from '../src/views/tb/device/videoBindingPreview';

const source = fs.readFileSync(new URL('../src/views/tb/device/VideoBinding.vue', import.meta.url), 'utf8');
const parsed = parse(source);
assert.equal(parsed.errors.length, 0, 'valid SFC template');
const script = compileScript(parsed.descriptor, { id: 'binding-view-test' });
const output = ts.transpileModule(script.content, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const a = {
  sourceId: 1,
  name: 'Gate A',
  provider: 'WVP_STREAM_PROXY',
  app: 'live',
  stream: 'a',
  mediaServerId: 'node',
  online: true,
  occupied: false,
};
const b = { ...a, sourceId: 2, name: 'Gate B', stream: 'b' };
const saved = {
  id: 'binding-id',
  tbDeviceId: 'device-id',
  cameraCode: 'stable',
  provider: 'WVP_STREAM_PROXY',
  streamApp: 'live',
  streamId: 'a',
  mediaServerId: 'node',
  updatedTime: 123,
  enabled: true,
};
const writes: any[] = [];
const catalogQueries: any[] = [];
const stops: string[] = [];
let confirmAnswer = false;
let failSave = false;
let readableOwners: any[] = [];
let failOwners = false;
const api = {
  getVideoCameras: async () => {
    if (failOwners) throw new Error('Owner details unavailable');
    return readableOwners;
  },
  getManagedVideoBinding: async () => ({ binding: null, source: null }),
  getVideoSources: async (_device: string, page: number, query: string) => {
    catalogQueries.push({ page, query });
    return { data: [a, b], total: 2, hasNext: false };
  },
  previewVideoSource: async () => ({
    sessionId: 'lease',
    protocol: 'hls',
    url: '/video-stream/live/a/hls.m3u8',
    expiresAt: Date.now() + 180000,
  }),
  stopVideoPreview: async (_device: string, session: string) => {
    stops.push(session);
  },
  saveManagedVideoBinding: async (_device: string, request: any) => {
    writes.push(request);
    if (failSave) throw { response: { status: 409 } };
    return saved;
  },
  deleteManagedVideoBinding: async () => undefined,
};
const context = vm.createContext({
  exports: {},
  setTimeout,
  clearTimeout,
  require: (name: string) => {
    if (name === 'vue') return vue;
    if (name === 'ant-design-vue')
      return {
        Modal: {
          confirm: (options: any) => {
            confirmAnswer ? options.onOk() : options.onCancel();
          },
        },
        message: { success() {} },
      };
    if (name === 'hls.js')
      return {
        __esModule: true,
        default: class {
          static isSupported() {
            return false;
          }
        },
      };
    if (name === '/@/api/tb/video') return api;
    if (name === './videoBindingPreview') return { createVideoBindingPreview };
    throw new Error('Unexpected import ' + name);
  },
});
vm.runInContext(output, context);
let state: any;
const component = context.exports.default;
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
const app = renderer.createApp(
  {
    ...component,
    setup(props: any, setupContext: any) {
      state = component.setup(props, setupContext);
      return () => null;
    },
  },
  { deviceId: 'device-id' },
);
app.mount({ children: [] });
for (let i = 0; i < 5; i++) await vue.nextTick();
assert.equal(state.loaded.value, true);
assert.equal(state.binding.value, null);
state.selectSource(a);
assert.equal(state.dirty.value, true);
await state.save();
assert.equal(writes.length, 0, 'rejecting unverified confirmation never writes');
assert.equal(state.saving.value, false);
state.videoElement.value = {
  pause() {},
  removeAttribute() {},
  load() {},
  canPlayType() {
    return 'probably';
  },
  play() {
    return Promise.resolve();
  },
};
await state.preview(a);
state.frameReady();
state.verified.value = true;
await state.save();
assert.equal(writes.length, 1, 'verified preview saves without unverified confirmation');
assert.equal(writes[0].expectedUpdatedTime, 0);
assert.equal(state.binding.value.id, 'binding-id');
assert.equal(state.dirty.value, false);
assert.deepEqual(stops, ['lease']);
state.editing.value = true;
state.selectSource(b);
assert.equal(await state.canLeave(), false, 'cancel leaving preserves dirty draft');
assert.equal(state.selected.value.sourceId, 2);
confirmAnswer = true;
failSave = true;
await state.save();
assert.equal(writes[1].expectedUpdatedTime, 123);
assert.equal(writes[1].expectedBindingId, 'binding-id');
assert.equal(state.binding.value.streamId, 'a', 'failed save preserves current binding');
assert.equal(state.selected.value.stream, 'b', 'failed save preserves reviewable draft');
assert.match(state.error.value, /已经变化/);
state.selectSource({ ...a, mediaServerId: 'changed-node' });
assert.equal(state.dirty.value, true, 'same source can refresh server node mapping');
assert.equal(state.verified.value, false, 'source selection invalidates verification');
assert.equal(await state.canLeave(), true);
state.search.value = 'old-filter';
state.page.value = 3;
await state.unbind();
assert.equal(state.binding.value, null);
assert.equal(state.selected.value, null);
assert.equal(state.editing.value, true);
assert.deepEqual(
  catalogQueries.at(-1),
  { page: 0, query: '' },
  'unbind reloads the complete catalog from its first page',
);
assert.ok(
  state.sources.value.some((item: any) => item.sourceId === a.sourceId),
  'the former source remains in the catalog',
);
failSave = false;
state.selectSource(a);
await state.save();
assert.equal(writes.at(-1).expectedUpdatedTime, 0, 'rebinding uses a fresh binding revision');
assert.equal(writes.at(-1).expectedBindingId, undefined);
assert.equal(state.binding.value.streamId, 'a', 'the former source can be selected and bound again');
a.occupied = true;
readableOwners = [
  { ...a, tbDeviceId: 'another-device', cameraCode: 'owner' },
  { ...b, tbDeviceId: 'unrelated-device' },
  { ...a, tbDeviceId: 'device-id' },
];
await state.fetchSources();
assert.equal(state.occupyingDevices(a).length, 1, 'only readable other devices bound to this exact source are listed');
assert.equal(state.occupyingDevices(a)[0].tbDeviceId, 'another-device');
assert.equal(state.occupyingDevices(b).length, 0);
failOwners = true;
await state.fetchSources();
assert.equal(state.sources.value.length, 2, 'owner lookup failure must not hide the source catalog');
assert.equal(state.occupyingDevices(a).length, 0, 'previous owner details must not survive refresh failure');
assert.equal(state.catalogError.value, '');
state.stopPreview();
await state.preview(b);
app.unmount();
assert.deepEqual(stops, ['lease', 'lease'], 'real component unmount releases its preview');
console.log('binding SFC draft, preview confirmation, conflict preservation, revision and leaving guard passed');
