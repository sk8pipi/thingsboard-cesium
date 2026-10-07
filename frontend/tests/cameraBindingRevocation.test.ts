import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as vue from 'vue';
import { parse, compileScript } from '@vue/compiler-sfc';

const timers = new Map<number, () => void>();
let nextTimer = 0;
const browser = {
  location: { origin: 'https://localhost:5173' },
  setInterval: (fn: () => void) => {
    timers.set(++nextTimer, fn);
    return nextTimer;
  },
  clearInterval: (id: number) => timers.delete(id),
};
const players: FakeHls[] = [];
class FakeHls {
  static Events = { MEDIA_ATTACHED: 'attached', MANIFEST_PARSED: 'manifest', ERROR: 'error' };
  static isSupported() {
    return true;
  }
  events: Record<string, (...args: any[]) => void> = {};
  destroyed = false;
  sources: string[] = [];
  constructor() {
    players.push(this);
  }
  attachMedia() {}
  on(event: string, fn: (...args: any[]) => void) {
    this.events[event] = fn;
  }
  loadSource(url: string) {
    this.sources.push(url);
  }
  destroy() {
    this.destroyed = true;
  }
}
const stops: any[] = [];
const sessionApi = {
  resolveCameraVideoSession: (runtime: any) =>
    runtime?.playbackSessionId ? { tbDeviceId: runtime.entityId, sessionId: runtime.playbackSessionId } : null,
  isSameCameraVideoSession: (a: any, b: any) => a?.tbDeviceId === b?.tbDeviceId && a?.sessionId === b?.sessionId,
  releaseCameraVideoSession: async (session: any) => {
    stops.push(session);
  },
};
function load(file: string, imports: Record<string, any>, sfc = true) {
  const source = fs.readFileSync(new URL(file, import.meta.url), 'utf8');
  const script = sfc ? compileScript(parse(source).descriptor, { id: file }).content : source;
  const context = vm.createContext({
    exports: {},
    window: browser,
    URL,
    Blob,
    DOMException,
    console: { warn() {}, error() {} },
    require: (name: string) => {
      if (name === 'vue') return vue;
      if (name === 'hls.js') return { __esModule: true, default: FakeHls };
      if (name in imports) return imports[name];
      throw new Error('Unexpected import ' + name);
    },
  });
  vm.runInContext(
    ts.transpileModule(script, {
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    }).outputText,
    context,
  );
  return sfc ? context.exports.default : context.exports;
}
const renderer = vue.createRenderer<any, any>({
  patchProp() {},
  insert() {},
  remove() {},
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  setText() {},
  setElementText() {},
  parentNode: () => null,
  nextSibling: () => null,
});
function mount(component: any, props: any, emit: (...args: any[]) => void = () => {}) {
  let state: any;
  const app = renderer.createApp({
    setup() {
      state = component.setup(props, { expose() {}, emit });
      return () => null;
    },
  });
  app.mount({});
  return { state, app };
}
async function flush() {
  for (let i = 0; i < 8; i++) await vue.nextTick();
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: any) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const source = { provider: 'WVP_STREAM_PROXY', app: 'live', stream: 'one' };
const popupProps = vue.reactive<any>({
  visible: true,
  runtimeInfo: {
    entityId: 'device',
    playbackSessionId: 'session-one',
    playbackSource: source,
    streamOnline: true,
    hlsUrl: '/video-stream/live/one/hls.m3u8',
  },
});
const popup = mount(
  load('../src/views/tb/map/components/CameraMonitorPopup.vue', {
    '../services/deviceProfilePresentation': { profileLabel: () => 'monitor' },
    '../services/cameraVideoSessionService': sessionApi,
    './CameraVideoOperations.vue': {},
  }),
  popupProps,
);
let cleared = 0;
let played = 0;
popup.state.videoEl.value = {
  readyState: 4,
  pause() {},
  removeAttribute() {
    cleared++;
  },
  load() {},
  play: async () => {
    played++;
  },
};
await flush();
const firstPlayer = players.at(-1)!;
firstPlayer.events.attached();
firstPlayer.events.manifest();
assert.equal(played, 1);
assert.equal(firstPlayer.sources.length, 1);

popupProps.runtimeInfo = { ...popupProps.runtimeInfo, streamOnline: undefined };
await flush();
assert.equal(popup.state.streamLabel.value, '视频流状态未知', 'missing media status is not offline');
const videoEvent = { target: popup.state.videoEl.value };
popup.state.handlePlaying(videoEvent);
assert.equal(popup.state.streamLabel.value, '视频播放中', 'actual browser playback determines the badge');
popup.state.handleWaiting(videoEvent);
assert.equal(popup.state.streamLabel.value, '视频缓冲中');
popup.state.handlePlaying(videoEvent);
popup.state.handlePause(videoEvent);
assert.equal(popup.state.streamLabel.value, '播放已暂停');
popup.state.handlePlaying(videoEvent);

const clearsBeforeTelemetry = cleared;
for (let tick = 0; tick < 6; tick++) {
  popupProps.runtimeInfo = {
    ...popupProps.runtimeInfo,
    fps: 20 + tick,
    bitrate: 1000 + tick,
    streamOnline: [false, true, undefined][tick % 3],
  };
  await flush();
  assert.equal(popup.state.streamLabel.value, '视频播放中', 'stale telemetry cannot contradict browser playback');
}
assert.equal(players.length, 1, 'periodic runtime object replacement must not recreate the live player');
assert.equal(firstPlayer.destroyed, false, 'telemetry updates keep the existing HLS instance');
assert.equal(cleared, clearsBeforeTelemetry, 'telemetry must not clear or reload the native video element');
assert.equal(stops.length, 0, 'telemetry retains the same playback lease');
assert.equal(popup.state.bitrateText.value, '1005 kbps', 'status text still updates without restarting video');

let statusResult: () => Promise<any> = async () => source;
const snapshot = deferred<Blob>();
let snapshotRequests = 0;
const emitted: any[][] = [];
const opsProps = vue.reactive<any>({
  visible: true,
  tbDeviceId: 'device',
  playbackSessionId: 'session-one',
  expectedSource: source,
});
const ops = mount(
  load('../src/views/tb/map/components/CameraVideoOperations.vue', {
    '/@/api/tb/video': {
      getVideoCameraStatus: () => statusResult(),
      getVideoSnapshot: () => {
        snapshotRequests++;
        return snapshot.promise;
      },
    },
    '/@/hooks/web/useMessage': { useMessage: () => ({ showMessage() {} }) },
    '../services/cameraRecordingSessionService': { releaseCameraRecordingSession: async () => {} },
  }),
  opsProps,
  (...args) => {
    emitted.push(args);
    if (args[0] === 'binding-invalidated') popup.state.handleBindingInvalidated(args[1], args[2]);
  },
);
await flush();
assert.equal(timers.size, 1);
assert.equal(ops.state.status.value, null, 'background binding checks do not populate the manual panel');
assert.equal(snapshotRequests, 0, 'opening the popup does not capture a snapshot');
await ops.state.refreshStatus();
assert.equal(ops.state.status.value.stream, 'one', 'manual refresh populates media status');
statusResult = async () => ({ ...source, readerCount: 5 });
for (const tick of timers.values()) tick();
await flush();
assert.equal(ops.state.status.value.readerCount, undefined, 'background checks do not replace the displayed snapshot');
const backgroundStatus = deferred<any>();
statusResult = () => backgroundStatus.promise;
void ops.state.refreshStatus(true);
assert.equal(ops.state.statusLoading.value, false, 'background check does not disable the refresh button');
statusResult = async () => ({ ...source, readerCount: 6 });
await ops.state.refreshStatus();
const queriedAt = ops.state.statusQueriedAt.value;
backgroundStatus.resolve({ ...source, readerCount: 9 });
await flush();
assert.equal(ops.state.status.value.readerCount, 6, 'late background response cannot overwrite a manual query');
assert.equal(ops.state.statusQueriedAt.value, queriedAt, 'background check does not change query time');
statusResult = async () => {
  throw { response: { status: 502 } };
};
await ops.state.refreshStatus(true);
assert.equal(ops.state.statusError.value, '', 'background transient errors do not alter the manual panel');
assert.equal(ops.state.status.value.readerCount, 6);
void ops.state.refreshSnapshot();
assert.equal(snapshotRequests, 1, 'only a manual snapshot request captures a frame');
statusResult = async () => {
  throw { response: { status: 502 } };
};
await ops.state.refreshStatus();
assert.equal(emitted.length, 0, 'temporary provider outage must not revoke a binding');
assert.equal(firstPlayer.destroyed, false);
const staleManualStatus = deferred<any>();
statusResult = () => staleManualStatus.promise;
void ops.state.refreshStatus();
statusResult = async () => {
  throw { response: { status: 404 } };
};
await ops.state.refreshStatus(true);
await flush();
assert.equal(emitted.length, 1);
assert.equal(timers.size, 0, 'revocation stops polling until a new device/session');
assert.equal(firstPlayer.destroyed, true, 'unbind destroys the actual popup HLS instance');
assert.ok(cleared > 0, 'native video source is cleared too');
assert.equal(stops[0].sessionId, 'session-one');
assert.equal(popup.state.playUrl.value, '');
staleManualStatus.resolve(source);
await flush();
assert.equal(ops.state.status.value, null, 'background revocation discards a late manual query');
assert.match(popup.state.displayMessage.value, /绑定已解除/);
popup.state.handlePlaying(videoEvent);
assert.equal(popup.state.streamLabel.value, '视频不可用', 'late native events cannot hide revocation');
assert.equal(popup.state.playerState.value, 'idle');
firstPlayer.events.manifest();
firstPlayer.events.attached();
assert.equal(played, 1, 'late HLS events cannot restart the revoked player');
assert.equal(firstPlayer.sources.length, 1);
snapshot.resolve(new Blob(['old snapshot']));
await flush();
assert.equal(ops.state.snapshotUrl.value, '', 'late snapshot cannot repopulate a revoked device');
popupProps.runtimeInfo = { ...popupProps.runtimeInfo, fps: 25 };
await flush();
assert.equal(popup.state.playUrl.value, '', 'unrelated telemetry updates cannot restore a revoked URL');

statusResult = async () => source;
popupProps.runtimeInfo = { ...popupProps.runtimeInfo, playbackSessionId: 'session-two', streamOnline: false };
opsProps.playbackSessionId = 'session-two';
await flush();
assert.equal(popup.state.bindingInvalidation.value, '');
assert.equal(popup.state.playerState.value, 'idle', 'a fresh session cannot inherit old playback state');
assert.equal(timers.size, 1);
assert.ok(players.length > 1, 'fresh authorized session initializes a new player even for the same URL');
assert.equal(popup.state.playerError.value, '', 'stale offline telemetry cannot block authorized playback');
const freshPlayer = players.at(-1)!;
popup.state.handlePlaying(videoEvent);
freshPlayer.events.error('error', { fatal: true });
assert.equal(popup.state.streamLabel.value, '视频不可用', 'fatal HLS errors clear the playback badge');
assert.equal(popup.state.playerState.value, 'idle');
popup.state.handlePlaying(videoEvent);
assert.equal(popup.state.streamLabel.value, '视频不可用', 'late native events cannot hide a destroyed player');
popup.state.handleBindingInvalidated('old-device', 'stale error');
assert.equal(popup.state.bindingInvalidation.value, '', 'old device events cannot revoke the current device');
statusResult = async () => ({ ...source, stream: 'replacement' });
await ops.state.refreshStatus();
await flush();
assert.match(popup.state.displayMessage.value, /绑定已更换/);
assert.equal(stops.at(-1).sessionId, 'session-two');

const pending = deferred<any>();
opsProps.tbDeviceId = 'next-device';
statusResult = () => pending.promise;
await flush();
opsProps.visible = false;
await flush();
pending.reject({ response: { status: 404 } });
await flush();
assert.equal(emitted.length, 2, 'late status response after close is ignored');
ops.app.unmount();
popup.app.unmount();
assert.equal(timers.size, 0);

let deviceStatus = 200;
let playbackStatus = 404;
let deviceActive = true;
const requestedDevices: string[] = [];
const runtimeService = load(
  '../src/views/tb/map/services/cameraDeviceRuntimeService.ts',
  {
    './deviceProfilePresentation': { readDeviceProfile: () => ({}) },
    '/@/api/tb/device': {
      getDeviceInfoById: async (id: string) => {
        if (deviceStatus !== 200) throw { response: { status: deviceStatus } };
        return { id: { id }, name: 'Camera', active: deviceActive };
      },
    },
    '/@/api/tb/video': {
      getVideoCameras: async () => [{ tbDeviceId: 'another-device', cameraCode: 'Camera', name: 'Camera' }],
      startVideoPlayback: async (id: string) => {
        requestedDevices.push(id);
        if (playbackStatus !== 200) throw { response: { status: playbackStatus } };
        return { ...source, url: '/video-stream/live/one/hls.m3u8', sessionId: 'new-session', online: true };
      },
    },
    '/@/api/tb/relation': { findRelationInfoListByFrom: async () => [], findRelationInfoListByTo: async () => [] },
    '/@/api/tb/telemetry': {
      getAttributes: async () => [{ key: 'hlsUrl', value: '/video-stream/legacy/hls.m3u8' }],
      getLatestTimeseries: async () => ({ online: true, streamOnline: true }),
    },
    '/@/enums/entityTypeEnum': { EntityType: { DEVICE: 'DEVICE' } },
    './cameraRpcCapabilities': { normalizeSupportedRpcMethods: () => [] },
  },
  false,
);
const unbound = await runtimeService.loadCameraRuntimeInfo('device', 'Camera');
assert.equal(unbound.entityId, 'device', 'existing unbound device must not fall back to a same-name bound camera');
assert.equal(unbound.hlsUrl, undefined, 'old attributes cannot provide a playback fallback');
assert.match(unbound.playbackError, /绑定已解除/);
deviceStatus = 500;
await runtimeService.loadCameraRuntimeInfo('device', 'Camera');
assert.equal(requestedDevices.at(-1), 'device', 'server errors must not remap the device identity');
deviceStatus = 200;
playbackStatus = 200;
const bound = await runtimeService.loadCameraRuntimeInfo('device', 'Camera');
assert.equal(bound.playbackSource.stream, 'one');
assert.equal(bound.playbackError, undefined);
deviceActive = false;
const offlineDeviceWithLiveStream = await runtimeService.loadCameraRuntimeInfo('device', 'Camera');
assert.equal(offlineDeviceWithLiveStream.online, false);
assert.equal(
  offlineDeviceWithLiveStream.streamOnline,
  true,
  'device heartbeat offline must not override provider media',
);
console.log(
  'camera playback status, telemetry stability, binding revocation, stale responses and UUID regressions passed',
);
