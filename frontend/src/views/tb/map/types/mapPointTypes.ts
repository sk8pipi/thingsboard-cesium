import type { DeviceProfileMetadata } from '../services/deviceProfilePresentation';
import type { DeviceLocation } from '../services/globalDeviceLocation';
import type { SensorPointStyleOverride } from '../services/sensorPointStyleService';
export type MapPointType = 'sensor' | 'camera';

export type MapPointEntityType = 'DEVICE' | 'ASSET';

export type MapEditorMode =
  | 'view'
  | 'editing'
  | 'pickingPoint'
  | 'selectingPointType'
  | 'configuringSensorPoint'
  | 'configuringCameraPoint';

export interface MapPointLocation {
  longitude: number;
  latitude: number;
  height?: number;
  heightMode?: 'absolute' | 'relativeToGround';
}

export interface BaseMapPoint extends MapPointLocation, Partial<DeviceProfileMetadata> {
  /** 地下展示只作用于当前大屏。省略时按地表显示。 */
  sceneLayer?: 'underground';
  pointStyleOverride?: SensorPointStyleOverride;
  sensorStyleOverride?: SensorPointStyleOverride;
  /** template 仅用于显式编辑草稿；正式显示统一采用设备世界坐标。 */
  positionSource?: 'template' | 'device';
  deviceLocation?: DeviceLocation;
  locationRevision?: number;
  locationPending?: boolean;
  locationProjectionPending?: boolean;
  locationStatus?: 'ready' | 'stale' | 'unavailable';
  /** 当前模板位置已经成功同步设备；不是历史坐标备份。 */
  deviceLocationSynced?: boolean;
  modelAnchor?: MapModelAnchor;
  id: string;
  type: MapPointType;
  name: string;
  entityType: MapPointEntityType;
  entityId: string;
  entityName: string;
  deviceCategory?: string;
  deviceProfile?: string;
  telemetryKeys?: string[];
  online?: boolean;
  statusText?: string;
  source?: 'manual' | 'device';
  locationSource?: 'deviceInfo' | 'attribute' | 'telemetry' | 'manual';
  createdAt: number;
  updatedAt: number;
}

export interface MapModelAnchor {
  frameVersion: 1;
  modelId: string;
  modelRevision: string;
  localPosition: { x: number; y: number; z: number };
  fallbackWorldPosition: { longitude: number; latitude: number; height: number };
  occlusion: 'physical' | 'alwaysVisible';
}

export type MapPickedLocation = Required<MapPointLocation> & {
  modelAnchor?: MapModelAnchor;
  sceneLayer?: BaseMapPoint['sceneLayer'];
  /** 选点预览用的井口相对垂深。 */
  wellDepth?: number;
};

export interface SensorDatasourceKey {
  name: string;
  type: 'timeseries' | 'attribute' | 'entityField' | 'alarmField';
  label?: string;
  units?: string;
  color?: string;
}

export interface SensorMapPoint extends BaseMapPoint {
  type: 'sensor';
  deviceType?: string;
  sensorType?: string;
  sensorStyleOverride?: {
    color?: string;
    iconColor?: string;
    offlineColor?: string;
    offlineIconColor?: string;
    ringColor?: string;
    offlineRingColor?: string;
    icon?: {
      viewBox: string;
      paths: string[];
    };
  };
  datasource?: {
    entityType: MapPointEntityType;
    entityId: string;
    entityName?: string;
    keys: SensorDatasourceKey[];
    pollMs?: number;
  };
  popupWidgetIds?: string[];
  color?: string;
  description?: string;
}

export interface CameraMapPoint extends BaseMapPoint {
  type: 'camera';
  entityType: 'DEVICE';
  color?: string;
  description?: string;
}

export type MapPoint = SensorMapPoint | CameraMapPoint;

export interface DevicePointBindingInfo {
  deviceId: string;
  deviceName?: string;
  pointId: string;
  pointName: string;
  pointType: MapPointType;
}

export interface CameraRuntimeInfo extends Partial<DeviceProfileMetadata> {
  entityId: string;
  entityName: string;
  cameraId?: string;
  cameraCode?: string;
  cameraName?: string;
  cameraModel?: string;
  hlsUrl?: string;
  streamUrl?: string;
  webRtcUrl?: string;
  rtspUrl?: string;
  flvUrl?: string;
  streamType?: string;
  playbackSessionId?: string;
  playbackExpiresAt?: number;
  playbackStatus?: 'offline' | 'starting' | 'ready' | 'degraded' | 'stopping' | 'failed';
  playbackProtocol?: 'hls';
  playbackSource?: { provider: string; app: string; stream: string };
  playbackError?: string;
  supportsLive?: boolean;
  supportsPlayback?: boolean;
  supportsPtz?: boolean;
  supportsZoom?: boolean;
  supportsPreset?: boolean;
  supportsAudio?: boolean;
  controlMode?: 'none' | 'thingsboardRpc' | 'gatewayRpc' | 'mediaServerProxy';
  supportedRpcMethods?: string[] | string;
  rpcTargetDeviceId?: string;
  rpcTargetDeviceName?: string;
  rpcTargetCameraId?: string;
  rpcGatewayMethod?: string;
  rpcTopic?: string;
  rpcPayloadMode?: 'plain' | 'gatewayTopic';
  rpcTargetMode?: 'device' | 'gateway';
  rpcCallType?: 'oneway' | 'twoway';
  rpcTimeout?: number;
  online?: boolean;
  streamOnline?: boolean;
  fps?: number;
  bitrate?: number;
  delayMs?: number;
  motion?: boolean;
  alarm?: boolean;
  recording?: boolean;
  videoLoss?: boolean;
  motionDetected?: boolean;
  tamperAlarm?: boolean;
}
