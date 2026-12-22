import assert from 'node:assert/strict';
import { buildOilfieldDashboardPreset } from '../src/views/tb/map/services/oilfieldDashboardPreset';
import {
  createDefaultMapTemplateState,
  getMapBusinessPoints,
  normalizeMapTemplateState,
  resolveMapDashboardCanvas,
  scopeMapDashboardRuntime,
} from '../src/views/tb/map/mapTemplateConfig';
import fs from 'node:fs';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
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
const oilfieldExpansion = readPageDocument(
  fs.readFileSync(new URL('../public/oilfield-expansion.json', import.meta.url), 'utf8'),
);
const expandedOilfield = importPageDraft(oilfieldExpansion, ['resources'], oilfield);
assert.deepEqual(expandedOilfield.scene.models.slice(0, 2), oilfield.scene.models);
assert.deepEqual(expandedOilfield.scene.globe, oilfield.scene.globe);
assert.deepEqual(expandedOilfield.scene.underground, oilfield.scene.underground);
assert.deepEqual(
  expandedOilfield.scene.models.slice(2).map(({ id }) => id),
  ['oilfield-02-surface', 'oilfield-02-underground', 'oilfield-03-surface', 'oilfield-03-underground'],
);
assert.doesNotThrow(() =>
  assertNoRemovedModelBindings(oilfield.scene.models, expandedOilfield.scene.models, [
    { entityId: 'existing', modelAnchor: { modelId: 'oilfield-demo-underground' } } as MapPoint,
  ]),
);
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
const injAsset = '11111111-1111-1111-1111-111111111111';
const prodAsset = '22222222-2222-2222-2222-222222222222';
const shared = createDefaultMapTemplateState();
const defaultLayout = [{ i: 'default', x: 0, y: 0, w: 2, h: 2 }];
const injLayout = [{ i: 'inj', x: 8, y: 10, w: 4, h: 3 }];
const views = normalizeMapTemplateState({
  ...shared,
  layout: defaultLayout,
  assetDashboards: {
    [injAsset]: { layout: injLayout, viewport: { ...shared.viewport, rows: 10, mode: 'fixed' } },
    [prodAsset]: { layout: [], viewport: shared.viewport },
    'invalid-asset-id': { layout: [], viewport: shared.viewport },
  },
});
assert.deepEqual(resolveMapDashboardCanvas(views).canvas?.layout, defaultLayout);
assert.deepEqual(resolveMapDashboardCanvas(views, injAsset).canvas?.layout, injLayout);
assert.equal(resolveMapDashboardCanvas(views, injAsset).canvas?.viewport.rows, 13);
assert.equal(resolveMapDashboardCanvas(views, prodAsset).dedicated, true);
assert.deepEqual(resolveMapDashboardCanvas(views, prodAsset).canvas?.layout, []);
assert.equal(resolveMapDashboardCanvas(views, 'unconfigured').dedicated, false);
assert.equal(resolveMapDashboardCanvas(views, '__proto__').dedicated, false);
assert.deepEqual(Object.keys(views.assetDashboards), [injAsset, prodAsset]);
const runtime = { inj: '注水井', prod: '采油井' };
assert.deepEqual(scopeMapDashboardRuntime(runtime, new Set(['inj'])), { inj: '注水井' });
assert.equal(scopeMapDashboardRuntime(runtime, null), runtime);
assert.deepEqual(
  getMapBusinessPoints({ excludedDeviceIds: ['inj', 'prod'] }, new Set(['inj'])).map((p) => p.entityId),
  ['inj'],
);
const demoDevices = [
  { deviceId: 'inj', deviceName: 'INJ-01 · 井口压力变送器' },
  { deviceId: 'prod', deviceName: 'PROD-01 · 井口压力变送器' },
];
const oilfieldPreset = buildOilfieldDashboardPreset('all', demoDevices);
assert.deepEqual(
  oilfieldPreset.widgets.map((w) => w.config.datasources?.[0]?.entityId),
  ['inj', 'prod'],
);
assert.deepEqual(
  oilfieldPreset.widgets.map((w) => w.config.datasources?.[0]?.keys?.[0]),
  ['wellheadPressure', 'tubingPressure'],
);
assert.equal(buildOilfieldDashboardPreset('INJ-01', demoDevices).widgets.length, 1);
assert.equal(buildOilfieldDashboardPreset('INJ-01', [...demoDevices, demoDevices[0]]).widgets.length, 0);
const newOilfieldDevices = [
  { deviceId: 'inj-new', deviceName: 'INJ-02 · 井口压力变送器' },
  { deviceId: 'prod-new', deviceName: 'PROD-02 · 井口压力变送器' },
];
const newOilfieldPreset = buildOilfieldDashboardPreset('PROD-02', [...demoDevices, ...newOilfieldDevices]);
assert.equal(newOilfieldPreset.widgets.length, 1);
assert.deepEqual(newOilfieldPreset.widgets[0].config.datasources?.[0]?.keys, ['tubingPressure']);
assert.equal(newOilfieldPreset.widgets[0].config.datasources?.[0]?.entityId, 'prod-new');
const expandedPreset = buildOilfieldDashboardPreset('all', [...demoDevices, ...newOilfieldDevices]);
assert.deepEqual(
  expandedPreset.widgets.map(({ placement: { x, y } }) => [x, y]),
  [
    [0, 0],
    [9, 0],
    [0, 9],
    [9, 9],
  ],
);
console.log('页面配置、绑定保护、仪表盘视图、油田预设与组件编译通过');
