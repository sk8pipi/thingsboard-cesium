import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as vue from 'vue';
import Hls from 'hls.js';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { createVideoBindingPreview } from '../src/views/tb/device/videoBindingPreview';

// Render the actual template so button bindings, conditional video refs and media events participate.
const source = fs.readFileSync(new URL('../src/views/tb/device/VideoBinding.vue', import.meta.url), 'utf8');
const { descriptor } = parse(source);
const script = compileScript(descriptor, { id: 'binding-render-test' });
const template = compileTemplate({
  id: 'binding-render-test',
  filename: 'VideoBinding.vue',
  source: descriptor.template!.content,
  compilerOptions: { bindingMetadata: script.bindings },
});
assert.deepEqual(template.errors, []);
assert.deepEqual(
  [...new Set([...template.code.matchAll(/_resolveComponent\("([^"]+)"\)/g)].map((match) => match[1]))].sort(),
  ['a-button', 'a-input-search'],
  'only the components installed by registerGlobComp may rely on global registration',
);
const slotStub = (tag: string) => ({
  setup(_props: any, { slots, attrs }: any) {
    return () => vue.h(tag === 'button' ? 'button' : 'div', attrs, slots.default?.() || attrs.message || '');
  },
});
const localComponents = Object.fromEntries(
  ['Alert', 'Checkbox', 'Descriptions', 'DescriptionsItem', 'Empty', 'Pagination', 'Space', 'Spin', 'Table', 'Tag'].map(
    (name) => [name, slotStub(name)],
  ),
);
const profileList = parse(
  fs.readFileSync(new URL('../src/views/tb/deviceProfile/list.vue', import.meta.url), 'utf8'),
).descriptor;
const profileScript = compileScript(profileList, { id: 'profile-alert-test' });
const profileTemplate = compileTemplate({
  id: 'profile-alert-test',
  filename: 'deviceProfile/list.vue',
  source: profileList.template!.content,
  compilerOptions: { bindingMetadata: profileScript.bindings },
});
assert.deepEqual(profileTemplate.errors, []);
assert.ok(
  !profileTemplate.code.includes('_resolveComponent("a-alert")'),
  'the monitor-name conflict alert must resolve without an uninstalled global component',
);
const output = ts.transpileModule(script.content + '\n' + template.code, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const bound = {
  id: 'binding-id',
  updatedTime: 123,
  enabled: true,
  cameraCode: 'camera',
  streamApp: 'live',
  streamId: 'bound',
  provider: 'WVP_STREAM_PROXY',
};
const candidate = {
  sourceId: 7,
  name: 'Candidate',
  app: 'live',
  stream: 'candidate',
  provider: 'WVP_STREAM_PROXY',
  online: true,
  occupied: false,
};
const starts: string[] = [],
  stops: string[] = [];
const timers = new Map<number, { callback: () => void; delay: number }>();
let timerId = 0,
  failCurrent = false,
  currentFailureReason = 'WVP video integration is disabled',
  catalogFailureReason = 'WVP video integration is disabled',
  rejectPlay = false,
  hlsSupported = false;
const descriptorFor = (sessionId: string, stream: string) => ({
  sessionId,
  protocol: 'hls',
  url: `/video-stream/live/${stream}/hls.m3u8`,
  expiresAt: Date.now() + 900000,
});
const hlsInstances: FakeHls[] = [];
class FakeHls {
  static DefaultConfig = Hls.DefaultConfig;
  static Events = { ERROR: 'error', MANIFEST_PARSED: 'manifest' };
  static isSupported() {
    return hlsSupported;
  }
  handlers = new Map<string, (...args: any[]) => void>();
  media: any;
  destroyed = false;
  constructor(public config: any) {
    hlsInstances.push(this);
  }
  on(event: string, handler: (...args: any[]) => void) {
    this.handlers.set(event, handler);
  }
  attachMedia(media: any) {
    assert.equal(media.tag, 'video');
    this.media = media;
  }
  loadSource() {
    this.handlers.get('manifest')?.();
  }
  destroy() {
    this.destroyed = true;
  }
}
const context = vm.createContext({
  exports: {},
  console: { warn() {} },
  setTimeout: (callback: () => void, delay: number) => {
    timers.set(++timerId, { callback, delay });
    return timerId;
  },
  clearTimeout: (id: number) => timers.delete(id),
  require: (name: string) => {
    if (name === 'vue') return vue;
    if (name === 'hls.js') return { __esModule: true, default: FakeHls };
    if (name === './videoBindingPreview') return { createVideoBindingPreview };
    if (name === 'ant-design-vue')
      return {
        ...localComponents,
        Modal: { confirm: (options: any) => options.onOk() },
        message: { success() {} },
      };
    if (name === '/@/api/tb/video')
      return {
        getManagedVideoBinding: async () => ({ binding: bound, source: null, message: '目录暂不可用' }),
        getVideoSources: async () => {
          throw {
            response: {
              status: 503,
              data: { message: catalogFailureReason },
            },
          };
        },
        startVideoPlayback: async (device: string) => {
          starts.push(`LIVE:${device}`);
          if (failCurrent) throw { response: { status: 503, data: { message: currentFailureReason } } };
          return descriptorFor('current-lease', 'bound');
        },
        stopVideoPlayback: async (device: string, request: any) => stops.push(`LIVE:${device}:${request.sessionId}`),
        previewVideoSource: async (device: string) => {
          starts.push(`PREVIEW:${device}`);
          return descriptorFor('draft-lease', 'candidate');
        },
        stopVideoPreview: async (device: string, session: string) => stops.push(`PREVIEW:${device}:${session}`),
      };
    throw new Error('Unexpected import ' + name);
  },
});
vm.runInContext(output, context);
let state: any;
const createNode = (tag: string) =>
  vue.markRaw({
    tag,
    props: {} as any,
    children: [] as any[],
    parent: null as any,
    text: '',
    style: {} as any,
    plays: 0,
    pause() {},
    removeAttribute() {},
    load() {},
    scrollIntoView() {},
    canPlayType() {
      return 'probably';
    },
    play() {
      this.plays++;
      return rejectPlay ? Promise.reject(new Error('blocked')) : Promise.resolve();
    },
  });
const renderer = vue.createRenderer<any, any>({
  patchProp: (node, key, _old, value) => {
    node.props[key] = value;
  },
  insert(child, parent, anchor) {
    if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
    const index = anchor ? parent.children.indexOf(anchor) : -1;
    parent.children.splice(index < 0 ? parent.children.length : index, 0, child);
    child.parent = parent;
  },
  remove(node) {
    if (node.parent) node.parent.children.splice(node.parent.children.indexOf(node), 1);
  },
  createElement: createNode,
  createText: (text) => ({ ...createNode('text'), text }),
  createComment: () => createNode('comment'),
  setText: (node, text) => {
    node.text = text;
  },
  setElementText: (node, text) => {
    node.text = text;
    node.children = [];
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1] || null,
});
const component = context.exports.default;
const app = renderer.createApp(
  {
    ...component,
    render: context.exports.render,
    setup(props: any, setupContext: any) {
      state = component.setup(props, setupContext);
      return state;
    },
  },
  { deviceId: 'device-id' },
);
for (const tag of ['button', 'input-search']) {
  app.component(`a-${tag}`, slotStub(tag));
}
const root = createNode('root');
app.mount(root);
const flush = async () => {
  for (let i = 0; i < 8; i++) await vue.nextTick();
};
await flush();
const all = (node: any): any[] => [node, ...node.children.flatMap(all)];
const textOf = (node: any): string => node.text + node.children.map(textOf).join('');
const button = (label: string) => all(root).find((node) => node.tag === 'button' && textOf(node).trim() === label);
assert.equal(button('试播当前源').props.disabled, false, 'catalog failure must not disable existing binding playback');
state.editing.value = true;
state.selected.value = candidate;
await flush();
assert.ok(textOf(root).includes('视频接入尚未启用'), 'catalog failure displays the actual integration state');
assert.ok(!textOf(root).includes('OWNER_TENANT_ID'), 'shared catalog never asks users to configure an owner');
assert.ok(!textOf(root).includes('当前租户 UUID'), 'catalog failure never asks for a tenant UUID');
catalogFailureReason = 'Configure VIDEO_WVP_OWNER_TENANT_ID before managing video sources';
await state.fetchSources();
await flush();
assert.match(textOf(root), /旧版视频目录规则/);
assert.match(textOf(root), /重启后端/);
assert.ok(!textOf(root).includes('OWNER_TENANT_ID'), 'old backend errors explain restart without exposing owner setup');
catalogFailureReason = 'WVP source catalog is unavailable';
await state.fetchSources();
await flush();
assert.match(textOf(root), /视频目录组件尚未就绪/);
catalogFailureReason = 'private-catalog-credential-sentinel';
await state.fetchSources();
await flush();
assert.ok(!textOf(root).includes(catalogFailureReason), 'unknown catalog failures do not expose upstream bodies');
await button('试播当前源').props.onClick();
await flush();
assert.deepEqual(starts, ['LIVE:device-id']);
assert.equal(state.selected.value.stream, 'candidate', 'current playback does not replace the draft');
const video = all(root).find((node) => node.tag === 'video');
assert.equal(video.src, '/video-stream/live/bound/hls.m3u8', 'API descriptor attaches to actual rendered video');
assert.equal(video.plays, 1);
video.props.onLoadeddata({ target: video });
assert.equal(state.playerReady.value, true);
assert.ok(
  [...timers.values()].every((timer) => timer.delay <= 180000),
  'drawer playback is bounded',
);
state.stopPreview();
await flush();
assert.deepEqual(stops, ['LIVE:device-id:current-lease']);

hlsSupported = true;
await state.preview(candidate);
await flush();
assert.equal(hlsInstances.at(-1)!.media.tag, 'video');
assert.equal(hlsInstances.at(-1)!.media.plays, 1, 'HLS starts after manifest event');
const startupPlayer = hlsInstances.at(-1)!;
const retryPolicy = startupPlayer.config.manifestLoadPolicy.default.errorRetry;
const retry = (status: number, count = 0, retryDefault = false) =>
  retryPolicy.shouldRetry(retryPolicy, count, false, { code: status }, retryDefault);
assert.equal(retry(404), true, 'a cold source may not have written the HLS manifest yet');
assert.equal(retry(404, 7), true);
assert.equal(retry(404, 8), false, 'persistent missing sources have a bounded retry budget');
assert.equal(retry(401), false, 'authentication failures are not treated as warming up');
assert.equal(retry(403), false);
assert.equal(retry(500, 0, true), true, 'normal HLS retry decisions are preserved');
assert.equal(retry(undefined as any), false, 'parsing failures are not retried as cold-start 404');
assert.equal(stops.length, 1, 'cold-start retry must retain the same lease');
startupPlayer.media.props.onLoadeddata({ target: startupPlayer.media });
assert.equal(retry(404), false, 'cold-start tolerance ends once a frame has loaded');
state.stopPreview();
await flush();
assert.equal(retry(404), false, 'stop invalidates retry callbacks');
assert.equal(startupPlayer.destroyed, true);
await state.preview(candidate);
await flush();
assert.equal(retry(404), false, 'old retry callbacks cannot affect the new preview');
const stalled = [...timers.values()].find((timer) => timer.delay === 25000)!;
assert.ok(stalled);
stalled.callback();
await flush();
assert.match(state.previewError.value, /未能加载/);
assert.ok(textOf(root).includes('未能加载'), 'frame timeout displays a visible explanation');
assert.equal(stops.at(-1), 'PREVIEW:device-id:draft-lease');
assert.equal(hlsInstances.at(-1)!.destroyed, true);

await state.preview(candidate);
await flush();
const failedPlayer = hlsInstances.at(-1)!;
failedPlayer.handlers.get('error')?.('error', {
  fatal: true,
  type: 'networkError',
  details: 'manifestLoadError',
  response: { code: 404 },
});
await flush();
assert.match(state.previewError.value, /预览无法播放/, 'exhausted loader retries still fail visibly');
assert.equal(state.playerReady.value, false);
assert.equal(failedPlayer.destroyed, true);
assert.equal(stops.at(-1), 'PREVIEW:device-id:draft-lease');

hlsSupported = false;
rejectPlay = true;
await state.previewCurrentBinding();
await flush();
assert.equal(state.autoplayBlocked.value, true);
assert.ok(textOf(root).includes('点击播放器'), 'autoplay refusal is visible');
const manualVideo = all(root).find((node) => node.tag === 'video');
manualVideo.props.onPlaying({ target: manualVideo });
assert.equal(state.autoplayBlocked.value, false, 'successful manual playback clears the autoplay notice');
state.stopPreview();
failCurrent = true;
await button('试播当前源').props.onClick();
await flush();
assert.match(state.previewError.value, /视频接入尚未启用/);
assert.ok(
  !state.previewError.value.includes('OWNER_TENANT_ID'),
  'disabled playback is not misreported as directory ownership',
);
currentFailureReason = 'private-upstream-credential-sentinel';
await button('试播当前源').props.onClick();
await flush();
assert.ok(!textOf(root).includes(currentFailureReason), 'unrecognized upstream error bodies are never displayed');
assert.equal(state.binding.value.id, bound.id);
assert.equal(state.selected.value.stream, 'candidate');
state.binding.value = null;
await flush();
assert.ok(button('刷新绑定'), 'unbound/conflicted state has a refresh action');
app.unmount();
console.log(
  'rendered current-source button, catalog failure, video ref, HLS, timeout, autoplay notice and lease isolation passed',
);
