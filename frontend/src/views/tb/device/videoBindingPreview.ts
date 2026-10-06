/** Owns only draft-preview leases. Superseded async responses are released immediately. */
export function createVideoBindingPreview<T extends { sessionId: string }>(
  start: (deviceId: string, source: any) => Promise<T>,
  stop: (deviceId: string, sessionId: string) => Promise<unknown>,
) {
  let generation = 0;
  let current: { deviceId: string; playback: T } | undefined;
  const release = (lease: typeof current) => {
    if (lease) void stop(lease.deviceId, lease.playback.sessionId).catch(() => undefined); // TTL is the fallback.
  };
  function reset() {
    generation++;
    release(current);
    current = undefined;
  }
  async function preview(deviceId: string, source: any) {
    reset();
    const ticket = generation;
    try {
      const playback = await start(deviceId, source);
      const lease = { deviceId, playback };
      if (ticket !== generation) {
        release(lease);
        return undefined;
      }
      current = lease;
      return playback;
    } catch (error) {
      if (ticket !== generation) return undefined;
      throw error;
    }
  }
  return { preview, reset };
}
