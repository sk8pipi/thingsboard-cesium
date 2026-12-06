export const BASE_MODEL_ASSET_ID = 4379830;

export function resolveMapPublicAssetUrl(path: string, base: string, origin: string): string {
  // Vite may expose "/vue" without a trailing slash. Treat it as a directory.
  const directory = base.endsWith('/') ? base : base + '/';
  return new URL(path, new URL(directory, origin)).href;
}

export const BASE_MODEL_CENTER = {
  longitude: 127.0,
  latitude: 37.5,
  heightOffset: 20,
};

export const MODEL_AUTO_FLY_VIEW = {
  longitude: 114.017221,
  latitude: 30.53956,
  height: 500,
  heading: 135,
  pitch: -30,
  roll: 0,
  duration: 1.5,
};

export const DEVICE_POINT_COMPACT_LAYOUT = {
  enabled: true,
  sensorSpacingMeters: 14,
  cameraRadiusMeters: 78,
  defaultSensorHeight: 18,
  defaultCameraHeight: 24,
};
