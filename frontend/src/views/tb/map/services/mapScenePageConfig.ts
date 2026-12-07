import type {
  MapSceneGlobe,
  MapSceneModel,
  MapTemplateScene,
  MapTopBarActionConfig,
  MapTopBarConfig,
  UndergroundView,
} from '../mapTemplateConfig';
import { createDefaultMapTopBarConfig, defaultUndergroundView, normalizeMapTopBarConfig } from '../mapTemplateConfig';
import { getEffectiveSceneModels } from './mapModelAnchorService';

export type PageGroup = 'globe' | 'resources' | 'underground' | 'buttons';
export const pageGroups: PageGroup[] = ['resources', 'globe', 'underground', 'buttons'];
export const groupNames = { globe: '地球与视角', resources: '场景资源', underground: '地下视图', buttons: '按钮布局' };
type PageDocument = Partial<Record<PageGroup, unknown>> & { format: string; version: number };
export type PageDraft = { scene: MapTemplateScene; topBar: MapTopBarConfig };
const format = 'thingsboard-cesium-page';

function object(value: unknown, name: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(name + '需要是对象');
  return value as Record<string, unknown>;
}
function list(value: unknown, name: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(name + '需要是数组');
  return value;
}
function string(value: unknown, name: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('请填写' + name);
  return value.trim();
}
function numeric(value: unknown, name: string, min = -Infinity, max = Infinity): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    throw new Error(name + '数值无效');
  return value;
}
function flag(value: unknown, name: string): boolean {
  if (typeof value !== 'boolean') throw new Error(name + '需要是布尔值');
  return value;
}
function unique<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) throw new Error('配置 ID 重复：' + item.id);
    seen.add(item.id);
  }
  return items;
}
function publicTilesetUrl(input: unknown) {
  const value = string(input, '3D Tiles URL');
  const url = new URL(value, 'https://dashboard.invalid/frontend/');
  const appRelative =
    value.startsWith('./') &&
    url.origin === 'https://dashboard.invalid' &&
    url.pathname.startsWith('/frontend/') &&
    !/%2f|%5c/i.test(url.pathname);
  const credentialParam = Array.from(url.searchParams.keys()).some((key) =>
    /token|secret|password|signature|credential|api[-_]?key|^(?:key|sig|auth|authorization|x-amz-.+|x-goog-.+)$/i.test(
      key,
    ),
  );
  if (
    (!/^https?:\/\//i.test(value) && !/^\/(?!\/)/.test(value) && !appRelative) ||
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.hash ||
    credentialParam
  ) {
    throw new Error('请使用不含凭据的 HTTP(S) 地址或站内绝对路径作为 3D Tiles URL');
  }
  return value;
}

function globe(value: unknown): MapSceneGlobe {
  const item = object(value, '地球与视角');
  if (item.preset !== 'default' && item.preset !== 'osm-ellipsoid') throw new Error('地球预设无效');
  if (item.initialView == null) return { preset: item.preset };
  const view = object(item.initialView, '初始视角');
  return {
    preset: item.preset,
    initialView: {
      longitude: numeric(view.longitude, '视角经度', -180, 180),
      latitude: numeric(view.latitude, '视角纬度', -90, 90),
      height: numeric(view.height, '视角椭球高度', 0),
      heading: numeric(view.heading, '视角航向'),
      pitch: numeric(view.pitch, '视角俯仰角', -90, 90),
      roll: numeric(view.roll, '视角横滚角'),
    },
  };
}
function model(input: unknown): MapSceneModel {
  const item = object(input, '模型');
  const id = string(item.id, '模型 ID');
  const name = string(item.name, '模型名称');
  if (item.type !== '3d-tiles') throw new Error(name + '仅支持 3D Tiles');
  const positioning = item.positioning ?? 'tileset';
  const layer = item.layer ?? 'surface';
  if (positioning !== 'local' && positioning !== 'tileset') throw new Error(name + '定位方式无效');
  if (layer !== 'surface' && layer !== 'underground') throw new Error(name + '图层无效');
  const source = item.source;
  if (source !== 'ion' && source !== 'url') throw new Error(name + '资源来源无效');
  const result: MapSceneModel = { id, name, source, type: '3d-tiles', positioning, layer, longitude: 0, latitude: 0 };
  if (source === 'ion') {
    result.assetId = numeric(item.assetId, name + ' Asset ID', 1);
    if (!Number.isSafeInteger(result.assetId)) throw new Error(name + ' Asset ID 需要是正整数');
  } else result.url = publicTilesetUrl(item.url);
  if (positioning === 'local') {
    result.longitude = numeric(item.longitude, name + '经度', -180, 180);
    result.latitude = numeric(item.latitude, name + '纬度', -90, 90);
    result.heightOffset = numeric(item.heightOffset, name + '地形高度偏移');
    result.heading = numeric(item.heading, name + '航向');
    result.pitch = numeric(item.pitch, name + '俯仰角');
    result.roll = numeric(item.roll, name + '横滚角');
    result.scale = numeric(item.scale, name + '缩放', Number.MIN_VALUE);
  }
  if (item.scopeAssetId != null) result.scopeAssetId = string(item.scopeAssetId, 'ThingsBoard 资产 UUID');
  if (item.revision != null) result.revision = string(item.revision, '资源版本');
  if (item.visible != null) result.visible = flag(item.visible, '资源显隐');
  return result;
}
function underground(value: unknown): UndergroundView {
  const item = object(value, '地下视图');
  return {
    enabled: flag(item.enabled, '地下视图开关'),
    opacity: numeric(item.opacity, '地表不透明度', 0, 1),
    ...(item.brightness == null ? {} : { brightness: numeric(item.brightness, '地下模型亮度', 0.5, 3) }),
    wells: unique(
      list(item.wells, '井筒').map((value) => {
        const well = object(value, '井筒');
        return {
          id: string(well.id, '井筒 ID'),
          name: string(well.name, '井筒名称'),
          longitude: numeric(well.longitude, '井口经度', -180, 180),
          latitude: numeric(well.latitude, '井口纬度', -90, 90),
          height: numeric(well.height, '井口椭球高度'),
          depth: numeric(well.depth, '垂深', Number.MIN_VALUE),
          ...(well.scopeAssetId != null ? { scopeAssetId: string(well.scopeAssetId, 'ThingsBoard 资产 UUID') } : {}),
        };
      }),
    ),
  };
}
function buttons(input: unknown, topBar: MapTopBarConfig) {
  const known = createDefaultMapTopBarConfig().actions;
  const changed = unique(
    list(input, '按钮').map((value) => {
      const item = object(value, '按钮');
      const action = known.find((a) => a.id === item.id);
      if (!action) throw new Error('包含未知的按钮 ID');
      if (item.region !== 'top' && item.region !== 'map') throw new Error('按钮位置需要是 top 或 map');
      return {
        ...action,
        region: item.region,
        label: string(item.label, '按钮名称'),
        order: numeric(item.order, '按钮顺序', 0, known.length),
        visible: flag(item.visible, '按钮显隐'),
      } as MapTopBarActionConfig;
    }),
  );
  return normalizeMapTopBarConfig({
    ...topBar,
    actions: topBar.actions.map((a) => changed.find((c) => c.id === a.id) ?? a),
  });
}
export function readPageDocument(json: string): PageDocument {
  const doc = object(JSON.parse(json), '配置文件');
  if (doc.format !== format || doc.version !== 1) throw new Error('请选择版本 1 的大屏页面配置 JSON');
  if (!pageGroups.some((key) => key in doc)) throw new Error('文件缺少可导入的配置分组');
  return doc as PageDocument;
}
export function importPageDraft(doc: PageDocument, groups: PageGroup[], current: PageDraft): PageDraft {
  let { scene, topBar } = current;
  if (!groups.length) throw new Error('请至少选择一个分组');
  if (groups.includes('globe')) scene = { ...scene, globe: globe(doc.globe) };
  if (groups.includes('resources')) {
    const resources = object(doc.resources, '场景资源');
    const models = unique(list(resources.models, '模型清单').map(model));
    const globeOnly = flag(resources.globeOnly, '仅地球');
    const mode = resources.mode ?? 'replace';
    if (mode !== 'add' && mode !== 'replace') throw new Error('资源导入方式需要是 add 或 replace');
    if (mode === 'add') {
      if (globeOnly || !models.length) throw new Error('追加模型需设置 globeOnly 为 false，并提供模型');
      models.unshift(...getEffectiveSceneModels(scene.models, scene.globeOnly));
      unique(models);
    }
    scene = { ...scene, globeOnly, models };
  }
  if (groups.includes('underground')) scene = { ...scene, underground: underground(doc.underground) };
  if (groups.includes('buttons')) topBar = buttons(doc.buttons, topBar);
  return { scene, topBar };
}
export function exportPageDocument({ scene, topBar }: PageDraft): PageDocument {
  const models = scene.models.map((m) =>
    model({
      ...m,
      positioning: m.positioning ?? 'local',
      heightOffset: m.heightOffset ?? m.height ?? 0,
      heading: m.heading ?? 0,
      pitch: m.pitch ?? 0,
      roll: m.roll ?? 0,
      scale: m.scale ?? 1,
    }),
  );
  return {
    format,
    version: 1,
    globe: globe(scene.globe ?? { preset: 'default' }),
    resources: { globeOnly: scene.globeOnly, models },
    underground: underground(scene.underground ?? defaultUndergroundView()),
    buttons: topBar.actions.map(({ id, label, visible, order, region }) => ({
      id,
      label,
      visible,
      order,
      region: region ?? 'top',
    })),
  };
}
