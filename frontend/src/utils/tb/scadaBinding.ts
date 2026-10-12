export function scadaBindingPlan(entity: any, settings: any, direction: 'read' | 'write') {
  if (
    !['DEVICE', 'ASSET'].includes(entity?.entityType) ||
    !/^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(entity?.id || '')
  )
    throw new Error('请选择合法设备或资产UUID');
  const action = settings?.action;
  const allowed =
    direction === 'read'
      ? ['DO_NOTHING', 'EXECUTE_RPC', 'GET_ATTRIBUTE', 'GET_TIME_SERIES', 'GET_ALARM_STATUS']
      : ['EXECUTE_RPC', 'SET_ATTRIBUTE', 'ADD_TIME_SERIES'];
  if (!allowed.includes(action)) throw new Error('此独立宿主不支持仪表盘状态/导航动作；配置保留');
  if (action === 'EXECUTE_RPC') {
    if (entity.entityType !== 'DEVICE') throw new Error('RPC仅支持设备');
    const rpc = settings.executeRpc;
    if (
      !rpc?.method?.trim() ||
      typeof rpc.method !== 'string' ||
      rpc.method.length > 255 ||
      !Number.isFinite(rpc.requestTimeout) ||
      rpc.requestTimeout < 1000 ||
      rpc.requestTimeout > 120000
    )
      throw new Error('RPC方法或超时无效');
    if (
      rpc.requestPersistent &&
      (!Number.isFinite(rpc.persistentPollingInterval) ||
        rpc.persistentPollingInterval < 1000 ||
        rpc.persistentPollingInterval > 60000)
    )
      throw new Error('持久RPC轮询须为1000～60000毫秒');
  }
  const config =
    action === 'GET_ATTRIBUTE'
      ? settings.getAttribute
      : action === 'GET_TIME_SERIES'
        ? settings.getTimeSeries
        : action === 'SET_ATTRIBUTE'
          ? settings.setAttribute
          : action === 'ADD_TIME_SERIES'
            ? settings.putTimeSeries
            : null;
  if (
    ['GET_ATTRIBUTE', 'GET_TIME_SERIES', 'SET_ATTRIBUTE', 'ADD_TIME_SERIES'].includes(action) &&
    (!config || !config.key?.trim() || config.key.length > 255 || /[\u0000-\u001f,]/.test(config.key))
  )
    throw new Error('属性/遥测键无效');
  if (
    action === 'GET_ATTRIBUTE' &&
    config.scope != null &&
    !['CLIENT_SCOPE', 'SHARED_SCOPE', 'SERVER_SCOPE'].includes(config.scope)
  )
    throw new Error('属性读取范围无效');
  if (action === 'SET_ATTRIBUTE' && !['SERVER_SCOPE', 'SHARED_SCOPE'].includes(config.scope))
    throw new Error('属性写入只支持SERVER/SHARED');
  if (entity.entityType === 'ASSET' && config?.scope && config.scope !== 'SERVER_SCOPE')
    throw new Error('资产属性仅使用SERVER_SCOPE');
  return { entity: { entityType: entity.entityType, id: entity.id }, action, config };
}
