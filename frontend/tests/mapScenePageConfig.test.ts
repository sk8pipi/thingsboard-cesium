import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { createDefaultMapTemplateState, normalizeMapTemplateState } from '../src/views/tb/map/mapTemplateConfig';
import {
  assertNoRemovedModelBindings,
  getEffectiveSceneModels,
} from '../src/views/tb/map/services/mapModelAnchorService';
import {
  exportPageDocument,
  importPageDraft,
  pageGroups,
  readPageDocument,
} from '../src/views/tb/map/services/mapScenePageConfig';
import type { MapPoint } from '../src/views/tb/map/types/mapPointTypes';

const old = createDefaultMapTemplateState();
old.scene.globeOnly = false;
const defaults = getEffectiveSceneModels([], false);
const bound = { entityId: 'device-1', modelAnchor: { modelId: defaults[0].id } } as MapPoint;
const view = {
  enabled: true,
  opacity: 0.25,
  wells: [{ id: 'w', name: '示意井', longitude: 110, latitude: 36, height: 30, depth: 800, scopeAssetId: 'field' }],
};
const tiles = {
  id: 'pipe',
  name: '地下管线',
  type: '3d-tiles',
  source: 'url',
  positioning: 'tileset',
  layer: 'underground',
  url: '/field/tileset.json',
};
const parseDocument = (parts: object) =>
  readPageDocument(JSON.stringify({ format: 'thingsboard-cesium-page', version: 1, ...parts }));
const file = parseDocument({
  resources: { mode: 'add', globeOnly: false, models: [tiles] },
  underground: view,
  buttons: [{ id: 'overview', label: '全景', region: 'map', order: 1, visible: true }],
  mapPoints: [{ entityId: 'injected' }],
  token: 'ignored',
});
const draft = importPageDraft(
  file,
  pageGroups.filter((key) => key in file),
  old,
);
assert.deepEqual(
  draft.scene.models.map((m) => m.id),
  [defaults[0].id, 'pipe'],
);
assert.doesNotThrow(() => assertNoRemovedModelBindings(defaults, draft.scene.models, [bound]));
assert.deepEqual(draft.scene.underground, view);
assert.deepEqual(old.scene.models, []);
assert.equal(old.scene.underground, undefined);
assert.equal(draft.topBar.actions.find((a) => a.id === 'overview')?.region, 'map');
assert.equal(draft.topBar.actions.find((a) => a.id === 'fullscreen')?.visible, true);
const onlyView = importPageDraft(file, ['underground'], old);
assert.equal(onlyView.scene.models, old.scene.models);
assert.equal(onlyView.topBar, old.topBar);
const exported = JSON.stringify(exportPageDocument(draft));
assert.doesNotMatch(exported, /device-1|mapPoints|token|ignored/);
const roundTrip = importPageDraft(readPageDocument(exported), pageGroups, old);
assert.deepEqual(exportPageDocument(roundTrip), exportPageDocument(draft));
const saved = normalizeMapTemplateState(JSON.parse(JSON.stringify({ ...old, ...draft })));
assert.deepEqual(saved.scene.underground, view);
assert.deepEqual(saved.topBar.actions, draft.topBar.actions);
assert.throws(() => importPageDraft(file, ['resources'], draft), /重复/);
for (const patch of [
  { scale: 3 },
  { longitude: 0 },
  { pitch: 23 },
  { positioning: 'tileset' as const },
  { assetId: 55 },
  { visible: false },
]) {
  assert.throws(
    () => assertNoRemovedModelBindings(defaults, [{ ...defaults[0], ...patch }], [bound, bound]),
    /1 个点位/,
  );
}
assert.doesNotThrow(() => assertNoRemovedModelBindings(defaults, [{ ...defaults[0], name: '另一名称' }], [bound]));
assert.throws(() => assertNoRemovedModelBindings(defaults, [], [bound]), /默认三维模型/);
assert.throws(() => assertNoRemovedModelBindings(defaults, defaults, [bound], true), /默认三维模型/);
const fixedModels = [{ ...defaults[0], positioning: 'tileset' as const }];
assert.doesNotThrow(() => assertNoRemovedModelBindings(fixedModels, fixedModels, [bound], true));
const invalidModels = [
  { ...tiles, positioning: 'local' },
  { ...tiles, url: 'javascript:invalid' },
  { ...tiles, url: 'https://example.invalid/t.json?token=omit' },
  { ...tiles, url: './../t.json' },
  { ...tiles, url: './%2e%2e/t.json' },
  { ...tiles, source: 'ion', assetId: -3 },
];
for (const m of invalidModels) {
  const bad = parseDocument({ resources: { globeOnly: false, models: [m] }, underground: view });
  assert.throws(() => importPageDraft(bad, ['resources'], old));
  assert.deepEqual(importPageDraft(bad, ['underground'], old).scene.underground, view);
}
assert.throws(() => parseDocument({ version: 2, underground: view }), /版本/);
assert.throws(() => readPageDocument('{}'));
const example = readPageDocument(
  fs.readFileSync(new URL('../public/oilfield-demo/page-config.json', import.meta.url), 'utf8'),
);
const oilfield = importPageDraft(example, ['globe', 'resources', 'underground'], createDefaultMapTemplateState());
assert.equal(oilfield.scene.globe?.preset, 'osm-ellipsoid');
assert.equal(oilfield.scene.globe?.initialView?.longitude, -113.0015);
assert.equal(oilfield.scene.models.length, 2);
assert.equal(oilfield.scene.underground?.enabled, true);
assert.equal(oilfield.scene.underground?.brightness, 1.6);
assert.equal(oilfield.scene.underground?.wells.length, 0);
assert.equal(importPageDraft(example, ['resources'], old).scene.globe, undefined);
assert.deepEqual(normalizeMapTemplateState({ ...old, scene: oilfield.scene }).scene.globe, oilfield.scene.globe);
const invalidGlobe = parseDocument({ globe: { preset: 'unknown-tile-source' }, underground: view });
assert.throws(() => importPageDraft(invalidGlobe, ['globe'], old), /预设无效/);
assert.throws(
  () => importPageDraft(parseDocument({ underground: { ...view, brightness: 4 } }), ['underground'], old),
  /亮度数值无效/,
);
assert.throws(() =>
  importPageDraft(
    parseDocument({ underground: { ...view, wells: [{ ...view.wells[0], depth: 0 }] } }),
    ['underground'],
    old,
  ),
);
for (const name of ['MapScreenTopBar', 'MapTopBarSettingsPanel', 'MapAssetSelector']) {
  const filename = name + '.vue';
  const source = fs.readFileSync(new URL('../src/views/tb/map/components/' + filename, import.meta.url), 'utf8');
  const { descriptor, errors } = parse(source);
  assert.deepEqual(errors, []);
  const script = compileScript(descriptor, { id: name });
  assert.deepEqual(
    compileTemplate({
      id: name,
      filename,
      source: descriptor.template!.content,
      compilerOptions: { bindingMetadata: script.bindings },
    }).errors,
    [],
  );
}
console.log('页面配置选择导入、追加、旧模型、导出往返、绑定保护、按钮与组件编译通过');
