import assert from 'node:assert/strict';
import { createVideoBindingPreview } from '../src/views/tb/device/videoBindingPreview';
import {
  readDeviceProfile,
  defaultProfileRule,
  resolveProfileRule,
} from '../src/views/tb/map/services/deviceProfilePresentation';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
const first = deferred<{ sessionId: string }>();
const second = deferred<{ sessionId: string }>();
const starts = [first, second];
const stopped: string[] = [];
const preview = createVideoBindingPreview(
  async () => starts.shift()!.promise,
  async (device, session) => {
    stopped.push(device + '/' + session);
  },
);
const oldResult = preview.preview('device-a', { stream: 'old' });
const newResult = preview.preview('device-b', { stream: 'new' });
second.resolve({ sessionId: 'new-lease' });
assert.deepEqual(await newResult, { sessionId: 'new-lease' });
first.resolve({ sessionId: 'late-lease' });
assert.equal(await oldResult, undefined);
assert.deepEqual(stopped, ['device-a/late-lease']);
preview.reset();
preview.reset();
assert.deepEqual(stopped, ['device-a/late-lease', 'device-b/new-lease']);
const closing = deferred<{ sessionId: string }>();
const closeStops: string[] = [];
const closePreview = createVideoBindingPreview(
  () => closing.promise,
  async (_device, session) => {
    closeStops.push(session);
  },
);
const closingResult = closePreview.preview('device-c', {});
closePreview.reset();
closing.resolve({ sessionId: 'after-unmount' });
assert.equal(await closingResult, undefined);
assert.deepEqual(closeStops, ['after-unmount']);

const ordinary = readDeviceProfile({ deviceProfileId: 'ordinary-id', deviceProfileName: 'monitor' });
assert.equal(defaultProfileRule(ordinary).pointKind, 'sensor');
const monitor = readDeviceProfile({
  entityMetadata: { deviceProfileId: 'monitor-id', deviceProfileName: 'monitor', deviceProfileSystemType: 'MONITOR' },
});
assert.equal(defaultProfileRule(monitor).pointKind, 'camera');
assert.equal(resolveProfileRule(monitor, { 'monitor-id': { pointKind: 'sensor' } }).pointKind, 'sensor');
assert.equal(
  defaultProfileRule(readDeviceProfile({ deviceProfileId: 'legacy', deviceProfileName: 'camera' })).pointKind,
  'camera',
);
console.log('monitor binding preview lifecycle and profile inheritance passed');
