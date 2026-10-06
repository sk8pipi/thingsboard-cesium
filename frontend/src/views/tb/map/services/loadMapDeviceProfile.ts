import { getDeviceProfileInfoById } from '/@/api/tb/deviceProfile';
import { readDeviceProfile, type DeviceProfileMetadata } from './deviceProfilePresentation';

/** A safe profile-info lookup gives new points the same role as runtime SSE metadata. */
export async function loadMapDeviceProfile<T extends { deviceProfileId?: { id?: string } }>(
  device: T,
  cache = new Map<string, Promise<DeviceProfileMetadata>>(),
): Promise<T & { entityMetadata: DeviceProfileMetadata }> {
  const metadata = readDeviceProfile(device);
  const id = metadata.deviceProfileId;
  if (!id) return { ...device, entityMetadata: metadata };
  if (!cache.has(id))
    cache.set(
      id,
      getDeviceProfileInfoById(id)
        .then((profile) => ({
          deviceProfileId: id,
          deviceProfileName: profile.name || metadata.deviceProfileName,
          deviceProfileImage: profile.image,
          deviceProfileSystemType: profile.systemType === 'MONITOR' ? ('MONITOR' as const) : undefined,
        }))
        .catch(() => metadata),
    );
  return { ...device, entityMetadata: await cache.get(id)! };
}
