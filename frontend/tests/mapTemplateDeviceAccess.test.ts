import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parse } from '@vue/compiler-sfc';
import ts from 'typescript';

const NULL_UUID = '13814000-1dd2-11b2-8080-808080808080';

function readFunctions(source: string, names: string[]) {
  const file = ts.createSourceFile('fixture.ts', source, ts.ScriptTarget.Latest, true);
  const functions = file.statements
    .filter(ts.isFunctionDeclaration)
    .filter((node) => node.name && names.includes(node.name.text));
  assert.equal(functions.length, names.length);
  return functions.map((node) => node.getText(file).replace(/^export\s+/, '')).join('\n');
}

const accessSource = fs.readFileSync(
  new URL('../src/views/tb/map/mapTemplateDeviceAccess.ts', import.meta.url),
  'utf8',
);
const assignSource = fs.readFileSync(new URL('../src/views/tb/dashboard/assignCustomer.vue', import.meta.url), 'utf8');
const { descriptor, errors } = parse(assignSource);
assert.deepEqual(errors, []);
const source = [
  readFunctions(accessSource, ['isUnassignedCustomerId']),
  readFunctions(descriptor.scriptSetup!.content, ['syncDevicesToSelectedCustomer', 'handleSubmit']),
].join('\n');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;

async function assign(customerByDevice: Record<string, string | undefined>) {
  const refs = Object.keys(customerByDevice).map((deviceId) => ({ deviceId, deviceName: deviceId }));
  const changes: string[] = [];
  const messages: string[] = [];
  const submit = vm.runInNewContext(js + '\nhandleSubmit;', {
    NULL_UUID,
    DASHBOARD_MAP_WIDGET_CONFIG_KEY: 'template',
    dashboardInfo: { value: { id: { id: 'oilfield' }, configuration: { template: {} } } },
    customerIds: { value: ['customer-1'] },
    syncTemplateDevices: { value: true },
    collectMapTemplateDeviceRefs: () => refs,
    inspectMapTemplateDeviceAccess: async () =>
      refs.map((ref) => ({ ref, device: { customerId: { id: customerByDevice[ref.deviceId] } } })),
    formatTemplateDeviceNames: (items: Array<{ ref: { deviceName: string } }>) =>
      items.map(({ ref }) => ref.deviceName).join('、'),
    assignDeviceToCustomer: async (customer: string, device: string) => changes.push(`${device} → ${customer}`),
    updateDashboardCustomers: async (dashboard: string, customers: string[]) =>
      changes.push(`${dashboard} → ${customers.join()}`),
    showMessage: (message: string) => messages.push(message),
    t: (key: string) => key,
    setModalProps: () => {},
    closeModal: () => {},
    setTimeout: () => {},
    emit: () => {},
    console: { error: () => {} },
  });
  await submit();
  return { changes, messages };
}

async function main() {
  const allowed = await assign({
    'device-null-uuid': NULL_UUID,
    'device-zero-uuid': '00000000-0000-0000-0000-000000000000',
    'device-no-customer': undefined,
    'device-already-owned': 'customer-1',
  });
  assert.deepEqual(allowed.changes, [
    'device-null-uuid → customer-1',
    'device-zero-uuid → customer-1',
    'device-no-customer → customer-1',
    'oilfield → customer-1',
  ]);

  const blocked = await assign({ 'available-device': NULL_UUID, 'occupied-device': 'customer-2' });
  assert.deepEqual(blocked.changes, []);
  assert.deepEqual(blocked.messages, ['以下设备已分配给其他客户，未自动改派：occupied-device']);
  console.log('大屏分配：未分配设备可同步，已有同客户设备跳过，其他客户设备阻止写入。');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
