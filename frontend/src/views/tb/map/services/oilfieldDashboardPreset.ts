import type { GridItem, TbWidgetConfig } from '../../dashboard/runtime/types';
import type { MapTemplateDeviceRef } from '../mapTemplateDeviceAccess';

type Metric = readonly [
  name: string,
  key: string,
  units: string,
  decimals: number,
  family: 'value' | 'valueChart' | 'gauge' | 'liquid',
  max?: number,
];

const injection: readonly Metric[] = [
  ['井口压力变送器', 'wellheadPressure', 'MPa', 2, 'valueChart'],
  ['井口流量计', 'injFlowRate', 'm³/h', 2, 'valueChart'],
  ['井下压力计', 'downholePressure', 'MPa', 2, 'gauge', 35],
  ['井下温度计', 'downholeTemp', '°C', 1, 'value'],
  ['配水器', 'distributor', 'm³/h', 2, 'value'],
  ['封隔器', 'packer', '', 0, 'value'],
];
const production: readonly Metric[] = [
  ['井口压力变送器', 'tubingPressure', 'MPa', 2, 'valueChart'],
  ['动液面监测', 'fluidLevel', 'm', 0, 'valueChart'],
  ['含水率监测', 'waterCut', '%', 1, 'gauge', 100],
  ['储油罐液位', 'tankLevel', '%', 1, 'liquid'],
  ['分离器液位', 'sepLevel', '%', 1, 'liquid'],
  ['抽油机运行状态', 'pumpRunning', '', 0, 'value'],
  ['井下压力计', 'downholePressure', 'MPa', 2, 'gauge', 34],
  ['井下温度计', 'downholeTemp', '°C', 1, 'value'],
  ['井口温度变送器', 'wellheadTemp', '°C', 1, 'value'],
  ['分离器压力变送器', 'sepPressure', 'MPa', 2, 'gauge', 2],
  ['电潜泵', 'pump', '', 0, 'value'],
  ['配电变压器', 'transformer', '', 0, 'value'],
  ['井场视频监控', 'cctv', '', 0, 'value'],
];

type Well = 'INJ-01' | 'PROD-01';
export type OilfieldDashboardView = Well | 'all';

export function getKnownOilfieldWells(devices: readonly MapTemplateDeviceRef[]): Set<Well> {
  return new Set(
    (['INJ-01', 'PROD-01'] as const).filter((well) =>
      devices.some(({ deviceName }) => deviceName.startsWith(well + ' · ')),
    ),
  );
}

export function buildOilfieldDashboardPreset(view: OilfieldDashboardView, devices: readonly MapTemplateDeviceRef[]) {
  const widgets: { placement: Omit<GridItem, 'i'>; key: string; title: string; config: TbWidgetConfig }[] = [];
  const missing: string[] = [];
  const wells = view === 'all' ? (['INJ-01', 'PROD-01'] as const) : [view];
  for (const well of wells) {
    const metrics = well === 'INJ-01' ? injection : production;
    const selected = view === 'all' ? metrics.slice(0, 3) : metrics;
    const split = Math.ceil(selected.length / 2);
    selected.forEach(([name, telemetryKey, units, decimals, family, max], index) => {
      const deviceName = `${well} · ${name}`;
      const matches = devices.filter((device) => device.deviceName === deviceName);
      if (matches.length !== 1) {
        missing.push(deviceName);
        return;
      }
      const title = view === 'all' ? `${well} ${name}` : name;
      const rightSide = view === 'all' ? well === 'PROD-01' : index >= split;
      const row = view === 'all' ? index : index % split;
      widgets.push({
        key: `native_${family}`,
        title,
        placement: { x: rightSide ? 9 : 0, y: row * 3, w: 3, h: 3 },
        config: {
          native: { showLabel: false, showDate: false, showLegend: false, ...(max ? { max } : {}) },
          datasources: [
            {
              type: 'device',
              entityType: 'DEVICE',
              entityId: matches[0].deviceId,
              name: deviceName,
              keys: [telemetryKey],
              dataKeys: [{ name: telemetryKey, type: 'timeseries', label: name, units, decimals }],
            },
          ],
        },
      });
    });
  }
  return { widgets, missing };
}
