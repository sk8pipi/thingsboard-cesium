import type { DeviceProfileRules } from './services/deviceProfilePresentation';
import type { CSSProperties } from 'vue';
import type { GridItem, WidgetAppearance } from '../dashboard/runtime/types';
import type { SensorPopupBinding } from './sensorPopupWidgetStorage';
import { normalizeDeviceTypeStyleKey, type SensorPointStyleOverride } from './services/sensorPointStyleService';
import type { MapPoint } from './types/mapPointTypes';
import type { TemplatePointLike } from '../dashboard/runtime/widgets/aggregate/templateDeviceResolver';

/** 仅保留业务筛选/采集字段，不保存安装坐标、模型锚点或历史位置。 */
type MapBusinessBinding = TemplatePointLike & Pick<MapPoint, 'sceneLayer'>;

export function toMapBusinessBinding(point: MapBusinessBinding): MapBusinessBinding {
  return {
    entityType: point.entityType,
    entityId: point.entityId,
    entityName: point.entityName,
    name: point.name,
    type: point.type,
    ...(point.sceneLayer === 'underground' ? { sceneLayer: point.sceneLayer } : {}),
    deviceCategory: point.deviceCategory,
    deviceProfile: point.deviceProfile,
    deviceProfileId: point.deviceProfileId,
    deviceProfileName: point.deviceProfileName,
    deviceType: point.deviceType,
    sensorType: point.sensorType,
    telemetryKeys: point.telemetryKeys,
    datasource: point.datasource,
  };
}

export function getMapBusinessPoints(
  state?: Partial<MapTemplateState> | null,
  deviceIds?: ReadonlySet<string> | null,
): TemplatePointLike[] {
  const points = [
    ...(state?.mapPoints || []),
    ...(state?.excludedDeviceIds || []).map((id) => ({
      ...toMapBusinessBinding(state?.excludedDeviceBindings?.[id] || {}),
      entityType: 'DEVICE',
      entityId: id,
      type: state?.excludedPointTypes?.[id],
    })),
  ];
  return deviceIds ? points.filter((point) => deviceIds.has(String(point.entityId || ''))) : points;
}

export function scopeMapDashboardRuntime<T>(
  devices: Record<string, T> | null | undefined,
  deviceIds?: ReadonlySet<string> | null,
) {
  return devices && deviceIds
    ? Object.fromEntries(Object.entries(devices).filter(([id]) => deviceIds.has(id)))
    : devices;
}

export const DASHBOARD_MAP_WIDGET_CONFIG_KEY = '__mapWidgetEditor';

export type MapTemplateScene = {
  globe?: MapSceneGlobe;
  underground?: UndergroundView;
  globeOnly: boolean;
  models: MapSceneModel[];
  terrains: any[];
};

export type MapSceneView = {
  longitude: number;
  latitude: number;
  height: number;
  heading: number;
  pitch: number;
  roll: number;
};

export type MapSceneGlobe = {
  preset: 'default' | 'osm-ellipsoid';
  initialView?: MapSceneView;
};

export type UndergroundWell = {
  id: string;
  name: string;
  longitude: number;
  latitude: number;
  height: number;
  depth: number;
  scopeAssetId?: string;
};

export const DEFAULT_UNDERGROUND_BRIGHTNESS = 1.5;
export type UndergroundView = { enabled: boolean; opacity: number; brightness?: number; wells: UndergroundWell[] };

export function defaultUndergroundView(): UndergroundView {
  return { enabled: false, opacity: 0.25, wells: [] };
}

export type MapSceneModel = {
  positioning?: 'local' | 'tileset';
  layer?: 'surface' | 'underground';
  scopeAssetId?: string;
  /** 同 URL 的模型内容被替换时递增，用于提示重新校准锚点。 */
  revision?: string;
  id: string;
  name: string;
  type: '3d-tiles';
  source: 'ion' | 'url';
  assetId?: number;
  url?: string;
  longitude: number;
  latitude: number;
  height?: number;
  heightOffset?: number;
  heading?: number;
  pitch?: number;
  roll?: number;
  scale?: number;
  visible?: boolean;
};

export type MapTemplateAppearance = Pick<WidgetAppearance, 'backgroundOpacity' | 'blurPx'>;

export type MapTemplateViewport = {
  designWidth: number;
  designHeight: number;
  columns: number;
  rows: number;
  mode: 'fill' | 'fixed';
};

export type MapDashboardCanvas = { layout: GridItem[]; viewport: MapTemplateViewport };

export type SensorDeviceTypeStyles = Record<string, SensorPointStyleOverride>;

export type MapTopBarActionType = 'overview' | 'settings' | 'fullscreen' | 'assets' | 'underground';

export type MapTopBarActionConfig = {
  region?: 'top' | 'map';
  id: MapTopBarActionType;
  type: MapTopBarActionType;
  visible: boolean;
  label: string;
  order: number;
};

export type MapTopBarConfig = {
  version: number;
  visible: boolean;
  height: number;
  brand: {
    visible: boolean;
    logoUrl: string;
    logoHeight: number;
    logoMaxWidth: number;
    name: string;
  };
  title: {
    visible: boolean;
    useDashboardTitle: boolean;
    text: string;
  };
  actions: MapTopBarActionConfig[];
};

const DEFAULT_MAP_TOP_BAR_ACTIONS: MapTopBarActionConfig[] = [
  { id: 'assets', type: 'assets', visible: true, label: '按资产显示', order: 0, region: 'top' },
  { id: 'overview', type: 'overview', visible: true, label: '\u603b\u89c8', order: 1 },
  { id: 'settings', type: 'settings', visible: true, label: '\u8bbe\u7f6e', order: 2 },
  { id: 'fullscreen', type: 'fullscreen', visible: true, label: '\u5168\u5c4f', order: 3 },
  { id: 'underground', type: 'underground', visible: true, label: '地下', order: 4, region: 'map' },
];

export function createDefaultMapTopBarConfig(): MapTopBarConfig {
  return {
    version: 2,
    visible: true,
    height: 64,
    brand: {
      visible: false,
      logoUrl: '',
      logoHeight: 34,
      logoMaxWidth: 120,
      name: '',
    },
    title: {
      visible: true,
      useDashboardTitle: true,
      text: '',
    },
    actions: DEFAULT_MAP_TOP_BAR_ACTIONS.map((action) => ({ ...action })),
  };
}

function normalizeSensorDeviceTypeStyles(value: unknown): SensorDeviceTypeStyles {
  if (!value || typeof value !== 'object') return {};
  return Object.entries(value as Record<string, SensorPointStyleOverride>).reduce<SensorDeviceTypeStyles>(
    (styles, [key, style]) => {
      if (style && typeof style === 'object') {
        styles[normalizeDeviceTypeStyleKey(key)] = style;
      }
      return styles;
    },
    {},
  );
}

export const DEFAULT_MAP_TEMPLATE_APPEARANCE: Required<MapTemplateAppearance> = {
  backgroundOpacity: 0.04,
  blurPx: 0,
};

export const DEFAULT_MAP_TEMPLATE_VIEWPORT: MapTemplateViewport = {
  designWidth: 1920,
  designHeight: 1080,
  columns: 12,
  rows: 25,
  mode: 'fill',
};

function clamp(value: unknown, fallback: number, min: number, max: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

export function normalizeMapTopBarConfig(value?: Partial<MapTopBarConfig> | null): MapTopBarConfig {
  const fallback = createDefaultMapTopBarConfig();
  const configuredActions = Array.isArray(value?.actions) ? value.actions : [];

  return {
    version: 2,
    visible: typeof value?.visible === 'boolean' ? value.visible : fallback.visible,
    height: clamp(value?.height, fallback.height, 48, 96),
    brand: {
      visible: typeof value?.brand?.visible === 'boolean' ? value.brand.visible : fallback.brand.visible,
      logoUrl: typeof value?.brand?.logoUrl === 'string' ? value.brand.logoUrl : fallback.brand.logoUrl,
      logoHeight: clamp(value?.brand?.logoHeight, fallback.brand.logoHeight, 20, 48),
      logoMaxWidth: clamp(value?.brand?.logoMaxWidth, fallback.brand.logoMaxWidth, 40, 160),
      name: typeof value?.brand?.name === 'string' ? value.brand.name : fallback.brand.name,
    },
    title: {
      visible: typeof value?.title?.visible === 'boolean' ? value.title.visible : fallback.title.visible,
      useDashboardTitle:
        typeof value?.title?.useDashboardTitle === 'boolean'
          ? value.title.useDashboardTitle
          : fallback.title.useDashboardTitle,
      text: typeof value?.title?.text === 'string' ? value.title.text : fallback.title.text,
    },
    actions: fallback.actions.map((defaultAction) => {
      const configured = configuredActions.find(
        (action) => action?.id === defaultAction.id || action?.type === defaultAction.type,
      );
      return {
        ...defaultAction,
        visible: typeof configured?.visible === 'boolean' ? configured.visible : defaultAction.visible,
        label:
          typeof configured?.label === 'string' && configured.label.trim()
            ? configured.label.trim()
            : defaultAction.label,
        order: clamp(configured?.order, defaultAction.order, 0, fallback.actions.length),
        region:
          configured?.region === 'map' || configured?.region === 'top'
            ? configured.region
            : (defaultAction.region ?? 'top'),
      };
    }),
  };
}

export function mapTemplateAppearanceStyle(appearance?: MapTemplateAppearance | null): CSSProperties {
  return {
    '--tb-template-widget-surface-opacity': clamp(
      appearance?.backgroundOpacity,
      DEFAULT_MAP_TEMPLATE_APPEARANCE.backgroundOpacity,
      0,
      1,
    ),
    '--tb-template-widget-surface-blur': `${clamp(
      appearance?.blurPx,
      DEFAULT_MAP_TEMPLATE_APPEARANCE.blurPx,
      0,
      40,
    )}px`,
  } as CSSProperties;
}

export function mapTopBarOffsetStyle(topBar?: Partial<MapTopBarConfig> | null): CSSProperties {
  const normalized = normalizeMapTopBarConfig(topBar);
  return {
    '--map-top-bar-offset': normalized.visible ? `${normalized.height}px` : '0px',
  } as CSSProperties;
}

export type MapTemplateState = {
  version: number;
  updatedTime?: number;
  scene: MapTemplateScene;
  layout: GridItem[];
  assetDashboards: Record<string, MapDashboardCanvas>;
  widgets: Record<string, any>;
  mapPoints: MapPoint[];
  /** 仅当前模板隐藏的设备 UUID，不删除设备或改变设备权限。 */
  excludedDeviceIds: string[];
  /** 移除点的类型提示，不保存旧位置或模型绑定。 */
  excludedPointTypes: Record<string, 'sensor' | 'camera'>;
  excludedDeviceBindings: Record<string, MapBusinessBinding>;
  sensorPopupBindings: SensorPopupBinding;
  sensorDeviceTypeStyles: SensorDeviceTypeStyles;
  deviceProfileStyles: DeviceProfileRules;
  profileMigrationBackup?: Record<string, any>;
  appearance: MapTemplateAppearance;
  topBar: MapTopBarConfig;
  viewport: MapTemplateViewport;
};

export function createDefaultMapTemplateState(): MapTemplateState {
  return {
    version: 7,
    scene: {
      globeOnly: true,
      models: [],
      terrains: [],
    },
    layout: [],
    assetDashboards: {},
    widgets: {},
    mapPoints: [],
    excludedDeviceIds: [],
    excludedPointTypes: {},
    excludedDeviceBindings: {},
    sensorPopupBindings: {},
    sensorDeviceTypeStyles: {},
    deviceProfileStyles: {},
    appearance: { ...DEFAULT_MAP_TEMPLATE_APPEARANCE },
    topBar: createDefaultMapTopBarConfig(),
    viewport: { ...DEFAULT_MAP_TEMPLATE_VIEWPORT },
  };
}

function normalizeMapTemplateViewport(
  value: Partial<MapTemplateViewport> | null | undefined,
  layout: GridItem[],
): MapTemplateViewport {
  const maximumLayoutRow = getMapTemplateLayoutRows(layout);

  return {
    designWidth: clamp(value?.designWidth, DEFAULT_MAP_TEMPLATE_VIEWPORT.designWidth, 1024, 7680),
    designHeight: clamp(value?.designHeight, DEFAULT_MAP_TEMPLATE_VIEWPORT.designHeight, 576, 4320),
    columns: Math.round(clamp(value?.columns, DEFAULT_MAP_TEMPLATE_VIEWPORT.columns, 1, 24)),
    rows: Math.max(maximumLayoutRow, Math.round(clamp(value?.rows, DEFAULT_MAP_TEMPLATE_VIEWPORT.rows, 1, 200))),
    mode: value?.mode === 'fixed' ? 'fixed' : 'fill',
  };
}

export function resolveMapDashboardCanvas(state?: MapTemplateState | null, assetId = '') {
  const assetCanvas =
    assetId && state?.assetDashboards && Object.hasOwn(state.assetDashboards, assetId)
      ? state.assetDashboards[assetId]
      : undefined;
  return { canvas: assetCanvas || state, dedicated: Boolean(assetCanvas) };
}

export function getMapTemplateLayoutRows(layout?: GridItem[] | null): number {
  if (!Array.isArray(layout)) return 0;

  return layout.reduce((maximum, item) => {
    const bottom = Number(item.y || 0) + Number(item.h || 0);
    return Number.isFinite(bottom) ? Math.max(maximum, Math.ceil(bottom)) : maximum;
  }, 0);
}

/**
 * Legacy fill layouts stretch occupied rows across the canvas. Once the user
 * resizes a widget, fixed mode retains the canvas row count so shrinking the
 * last widget is not undone by stretching. Empty layouts use configured rows.
 */
export function resolveMapTemplateViewportForLayout(
  viewport: Partial<MapTemplateViewport> | null | undefined,
  layout?: GridItem[] | null,
  widgets?: Record<string, unknown> | null,
): MapTemplateViewport {
  const normalized = normalizeMapTemplateViewport(viewport, []);
  const renderableLayout = widgets ? (layout || []).filter((item) => Boolean(widgets[item.i])) : layout;
  const occupiedRows = getMapTemplateLayoutRows(renderableLayout);
  return {
    ...normalized,
    rows: normalized.mode === 'fixed' ? Math.max(occupiedRows, normalized.rows) : occupiedRows || normalized.rows,
  };
}

export function normalizeMapTemplateState(state?: Partial<MapTemplateState> | null): MapTemplateState {
  const fallback = createDefaultMapTemplateState();
  const scene: Partial<MapTemplateScene> = state?.scene || {};
  const sourceVersion = Number(state?.version || 1);
  const layout = Array.isArray(state?.layout) ? state.layout : [];
  const excludedDeviceIds = Array.isArray(state?.excludedDeviceIds)
    ? [
        ...new Set(
          state.excludedDeviceIds
            .filter((id) => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      ]
    : [];

  return {
    ...fallback,
    ...(state || {}),
    version: sourceVersion < 7 ? 7 : sourceVersion,
    scene: {
      ...fallback.scene,
      ...scene,
      models: Array.isArray(scene.models) ? scene.models : [],
      terrains: Array.isArray(scene.terrains) ? scene.terrains : [],
    },
    layout,
    assetDashboards: Object.fromEntries(
      Object.entries(state?.assetDashboards || {}).flatMap(([assetId, canvas]) => {
        if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(assetId) || !Array.isArray(canvas?.layout)) {
          return [];
        }
        const assetLayout = canvas.layout.filter((item) => item && typeof item.i === 'string');
        return [
          [assetId, { layout: assetLayout, viewport: normalizeMapTemplateViewport(canvas.viewport, assetLayout) }],
        ];
      }),
    ),
    widgets: state?.widgets && typeof state.widgets === 'object' ? state.widgets : {},
    mapPoints: Array.isArray(state?.mapPoints) ? state.mapPoints : [],
    excludedDeviceIds,
    excludedPointTypes: Object.fromEntries(
      Object.entries(state?.excludedPointTypes || {}).filter(
        ([id, type]) => excludedDeviceIds.includes(id) && (type === 'sensor' || type === 'camera'),
      ),
    ),
    sensorPopupBindings:
      state?.sensorPopupBindings && typeof state.sensorPopupBindings === 'object' ? state.sensorPopupBindings : {},
    excludedDeviceBindings: Object.fromEntries(
      excludedDeviceIds.map((id) => [
        id,
        { ...toMapBusinessBinding(state?.excludedDeviceBindings?.[id] || {}), entityType: 'DEVICE', entityId: id },
      ]),
    ),
    sensorDeviceTypeStyles: normalizeSensorDeviceTypeStyles(state?.sensorDeviceTypeStyles),
    deviceProfileStyles:
      state?.deviceProfileStyles && typeof state.deviceProfileStyles === 'object' ? state.deviceProfileStyles : {},
    profileMigrationBackup: state?.profileMigrationBackup,
    appearance: {
      ...fallback.appearance,
      ...(state?.appearance || {}),
    },
    topBar: normalizeMapTopBarConfig(state?.topBar),
    viewport: normalizeMapTemplateViewport(state?.viewport, layout),
  };
}
