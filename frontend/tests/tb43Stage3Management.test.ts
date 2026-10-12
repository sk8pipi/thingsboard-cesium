import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { ManagementSession } from '../src/utils/tb/managementSession';
import { cloneDraft } from '../src/utils/tb/ruleGraph';
import {
  compareVersion,
  connectorDefault,
  connectorNames,
  decodeGateway,
  encodeGateway,
  gatewayCredentials,
  gatewayGeneralDefaults,
  validateGeneral,
  validateConnector,
  gatewayConnectorRows,
  changeLegacyConnector,
  gatewayRecord,
  connectorFilename,
} from '../src/utils/tb/gateway';
import { inferSchema } from '../src/utils/tb/managementSchema';
import { bridgeMessage, frameMetadata, defaultProperties, safePropertyValues } from '../src/utils/tb/scada';
import { pendingObjectDraft, validateObjectDraft } from '../src/utils/tb/objectDraft';
import { managementSecrets, maskManagementText } from '../src/utils/tb/managementRedaction';
import { scadaBindingPlan } from '../src/utils/tb/scadaBinding';
import { samples, latestValues, mergeState } from '../src/utils/tb/managementTelemetry';
import { aiModelSchema, aiChatRequest, changeAiProvider, aiProviderFields } from '../src/utils/tb/aiModels';
import { notificationChannels, mergeDeliveryTemplates, mergeConfig } from '../src/utils/tb/notificationChannels';
import { validateMobileApp, validateMobilePage, mobileConfiguration } from '../src/utils/tb/mobile';
import { validateVcRequest } from '../src/utils/tb/versionControl';
import { validateSchema } from '../src/utils/tb/schema';
const id = '11111111-1111-1111-1111-111111111111';
const entity = { entityType: 'DEVICE', id };
assert.deepEqual(connectorNames('["a","a"]'), ['a']);
assert.throws(() => connectorNames('[{}]'));
assert(compareVersion('3.10.0', '3.7.2') > 0);
for (const type of ['mqtt', 'opcua', 'modbus', 'socket', 'bacnet', 'rest'])
  assert(Object.keys(connectorDefault(type, '3.8.0')).length > 0);
assert(connectorDefault('mqtt', '3.8.0').broker);
const encoded = encodeGateway({ thingsboard: { thingsboard: { host: '中文' } }, mqtt: [{ name: '连接器' }] });
assert.deepEqual(decodeGateway(encoded), {
  thingsboard: { thingsboard: { host: '中文' } },
  mqtt: [{ name: '连接器' }],
});
const cred: any = {
  id: { id: 'keep' },
  version: 4,
  deviceId: entity,
  credentialsType: 'ACCESS_TOKEN',
  credentialsId: 'old',
  credentialsValue: '',
};
const mqtt = gatewayCredentials(cred, {
  type: 'usernamePassword',
  username: 'user',
  clientId: 'client',
  password: 'test',
});
assert.equal(mqtt.version, 4);
assert.equal(JSON.parse(mqtt.credentialsValue).userName, 'user');
assert.equal(cred.credentialsId, 'old');
const cfg: any = gatewayGeneralDefaults();
cfg.general_configuration.security.accessToken = 'test';
validateGeneral(cfg);
assert.throws(() => validateGeneral({ ...cfg, general_configuration: { ...cfg.general_configuration, port: 70000 } }));
assert.throws(() => validateConnector({ name: 'active_connectors', type: 'mqtt', configurationJson: {} }));
assert.equal(inferSchema({ password: 'x' }).password.kind, 'secret');
assert.equal(inferSchema({ records: [{ secret: 'x' }] }).records.item?.fields?.secret.kind, 'secret');
assert.equal(inferSchema({ headers: { Authorization: 'test' } }).headers.fields?.Authorization.kind, 'secret');
assert.equal(inferSchema({ credentials: { password: 'test' } }).credentials.kind, 'object');
assert.throws(() => validateConnector({ name: 'configuration', type: 'mqtt', configurationJson: {} }));
const oldLegacy: any = {
  thingsboard: {
    thingsboard: { host: 'test' },
    connectors: [{ name: 'old', type: 'mqtt', configuration: 'old.json', unknown: true }],
  },
  mqtt: [{ name: 'old', config: { broker: { port: 1883 } }, extension: 5 }],
};
const oldChange = changeLegacyConnector(
  oldLegacy,
  {},
  { name: 'new', type: 'mqtt', configuration: 'new.json', configurationJson: { broker: { port: 1884 } } },
  true,
  'old',
);
assert.equal(oldChange.legacy.thingsboard.connectors[0].name, 'new');
assert.equal(oldChange.legacy.thingsboard.connectors[0].unknown, true);
assert.equal(oldChange.legacy.mqtt[0].extension, 5);
assert.equal(oldLegacy.mqtt[0].name, 'old');
const disabledLegacy = changeLegacyConnector(
  oldChange.legacy,
  {},
  { name: 'new', type: 'mqtt', configurationJson: { broker: { port: 1884 } } },
  false,
  'new',
);
assert.equal(disabledLegacy.drafts.new.connector, 'mqtt');
assert.equal(disabledLegacy.legacy.thingsboard.connectors.length, 0);
const enabledLegacy = changeLegacyConnector(
  disabledLegacy.legacy,
  disabledLegacy.drafts,
  gatewayConnectorRows('legacy', {}, {}, {}, disabledLegacy.legacy, disabledLegacy.drafts)[0],
  true,
  'new',
);
assert.equal(enabledLegacy.legacy.mqtt[0].extension, 5);
assert.equal(enabledLegacy.legacy.thingsboard.connectors[0].unknown, true);
assert.equal(connectorFilename('My MQTT connector'), 'myMqttConnector.json');
assert.throws(() => validateConnector({ name: 'a', type: 'mqtt', configuration: '', configurationJson: {} }));
assert.throws(() =>
  validateConnector({ name: 'a', type: 'mqtt', configuration: 'dup.json', configurationJson: {} }, [], '', [
    { name: 'b', configuration: 'dup.json' },
  ]),
);
assert.equal(
  gatewayConnectorRows(
    'grouped',
    { active_connectors: ['a'], a: JSON.stringify({ type: 'mqtt' }) },
    {},
    { a: { configVersion: '3.8' } },
    {},
    {},
  )[0].configVersion,
  '3.8',
);
assert.equal(gatewayConnectorRows('legacy', {}, {}, {}, oldLegacy, {})[0].configurationJson.broker.port, 1883);
const pendingDraft: any = { nested: { key: 1 } };
pendingObjectDraft(pendingDraft.nested, true);
assert.throws(() => validateObjectDraft(pendingDraft));
pendingObjectDraft(pendingDraft.nested, false);
assert.doesNotThrow(() => validateObjectDraft(pendingDraft));
assert(
  !maskManagementText(
    'accessToken="token-test" rtsp://user:password@camera',
    managementSecrets({ security: { accessToken: 'token-test' } }),
  ).includes('token-test'),
);
const sanitized = safePropertyValues(
  {
    group: { password: 'should-not-pass', visible: 'ok' },
    items: [{ password: 'should-not-pass', visible: 'ok' }],
    unknown: 'should-not-pass',
  },
  [
    {
      id: 'group',
      type: 'fieldset',
      properties: [
        { id: 'password', type: 'password' },
        { id: 'visible', type: 'text' },
      ],
    },
    {
      id: 'items',
      type: 'array',
      arrayItemType: 'fieldset',
      properties: [
        { id: 'password', type: 'password' },
        { id: 'visible', type: 'text' },
      ],
    },
  ],
);
assert(!JSON.stringify(sanitized).includes('should-not-pass'));
assert.equal(sanitized.items[0].visible, 'ok');
const session = new ManagementSession();
const ticket = session.current();
let resolve!: (x: any) => void;
const slow = session.wait(new Promise((done) => (resolve = done)), ticket);
session.next();
resolve('late');
await assert.rejects(slow);
assert.deepEqual(
  latestValues({
    a: [
      { ts: 1, value: 2 },
      { ts: 2, value: 3 },
    ],
    b: { data: [{ ts: 1, value: 4 }] },
  }),
  { a: 3, b: 4 },
);
assert.equal(
  mergeState([{ key: 'active', value: false, lastUpdateTs: 1 }], { active: [{ ts: 2, value: true }] }).active,
  true,
);
assert.equal(samples({ data: [{ ts: 2, value: 1 }] }).length, 1);
const model: any = {
  name: 'm',
  modelType: 'CHAT',
  configuration: {
    provider: 'OPENAI',
    modelId: 'model',
    providerConfig: { baseUrl: 'https://private.example/v1', extension: 'keep' },
    extension: 'keep',
  },
};
assert.equal(validateSchema(model, aiModelSchema(model)).length, 0);
assert.equal(aiChatRequest(model, 'hello').chatModelConfig.maxRetries, 0);
changeAiProvider(model.configuration, 'OLLAMA', 'OPENAI');
assert.equal(model.configuration.providerConfig.baseUrl, undefined);
assert.equal(model.configuration.providerConfig.extension, 'keep');
assert.equal(model.configuration.providerConfig.auth.type, 'NONE');
assert.equal(Object.keys(aiProviderFields).length, 9);
const channels = mergeDeliveryTemplates(
  { WEB: { enabled: true, extension: 1 }, CUSTOM: { enabled: true, unknown: 2 } },
  Object.fromEntries(notificationChannels.map((k) => [k, k === 'MICROSOFT_TEAMS'])),
  { MICROSOFT_TEAMS: { body: 'hello' } },
);
assert.equal(channels.WEB.enabled, false);
assert.equal(channels.WEB.extension, 1);
assert.equal(channels.CUSTOM.unknown, 2);
assert.equal(channels.MICROSOFT_TEAMS.method, 'MICROSOFT_TEAMS');
const web = mergeDeliveryTemplates(
  {
    WEB: {
      enabled: true,
      additionalConfig: {
        actionButtonConfig: { enabled: true, dashboardId: id, extension: 5 },
        icon: { icon: 'keep' },
      },
    },
  },
  { WEB: true },
  { WEB: { body: 'new', additionalConfig: { actionButtonConfig: { enabled: false } } } },
);
assert.equal(web.WEB.additionalConfig.actionButtonConfig.dashboardId, id);
assert.equal(web.WEB.additionalConfig.actionButtonConfig.extension, 5);
assert.throws(() => validateMobileApp({ pkgName: 'com.test', appSecret: 'invalid', platformType: 'ANDROID' }));
assert.throws(() =>
  validateMobileApp({ pkgName: 'com.test', appSecret: ' ' + btoa('x'.repeat(64)), platformType: 'ANDROID' }),
);
validateMobileApp({
  pkgName: 'com.test.app',
  appSecret: btoa('x'.repeat(64)),
  platformType: 'ANDROID',
  status: 'DRAFT',
  versionInfo: { minVersion: '1.2.3-beta+build' },
});
const page: any = { type: 'WEB_VIEW', label: '测试', url: 'localhost:8080/view' };
validateMobilePage(page);
assert.equal(page.url, 'localhost:8080/view');
assert.throws(() => validateMobilePage({ type: 'CUSTOM', label: 'x', path: 'bad' }));
assert.throws(() => validateMobilePage({ type: 'WEB_VIEW', label: 'x', url: 'javascript:alert(1)' }));
assert.equal(
  mobileConfiguration({ title: 't' }, { pkgName: 'com.test', appSecret: 'fake' }, null, 'https://tb.example')
    .thingsboardAndroidAppSecret,
  'fake',
);
validateVcRequest({
  type: 'COMPLEX',
  versionName: 'save',
  branch: 'main',
  syncStrategy: 'MERGE',
  entityTypes: { DEVICE: { allEntities: true, saveCredentials: true } },
});
assert.throws(() =>
  validateVcRequest({ type: 'COMPLEX', versionName: 'save', branch: 'main', syncStrategy: 'BAD', entityTypes: {} }),
);
assert.throws(() => scadaBindingPlan({ ...entity, id: '../bad' }, { action: 'DO_NOTHING' }, 'read'));
assert.throws(() =>
  scadaBindingPlan(entity, { action: 'SET_ATTRIBUTE', setAttribute: { key: 'a', scope: 'CLIENT_SCOPE' } }, 'write'),
);
assert.throws(() =>
  scadaBindingPlan(
    { entityType: 'ASSET', id },
    { action: 'EXECUTE_RPC', executeRpc: { method: 'get', requestTimeout: 5000 } },
    'read',
  ),
);
assert.throws(() => scadaBindingPlan(entity, { action: 'GET_DASHBOARD_STATE' }, 'read'));
assert.equal(
  scadaBindingPlan(entity, { action: 'ADD_TIME_SERIES', putTimeSeries: { key: 'a' } }, 'write').config.key,
  'a',
);
assert(bridgeMessage({ channel: 'c', generation: 1, type: 'action', behaviorId: 'a', requestId: 'r' }, 'c', 1));
assert(!bridgeMessage({ channel: 'c', generation: 0, type: 'action', behaviorId: 'a', requestId: 'r' }, 'c', 1));
assert(!bridgeMessage({ channel: 'c', generation: 1, type: 'http', url: '/api/admin' }, 'c', 1));
assert(
  !bridgeMessage(
    { channel: 'c', generation: 1, type: 'action', behaviorId: 'a', requestId: 'r', value: 'x'.repeat(65000) },
    'c',
    1,
  ),
);
assert.equal(
  frameMetadata({
    stateRenderFunction: '',
    tags: [],
    behavior: [{ id: 'a', type: 'action', defaultSetValueSettings: { password: 'fake' } }],
    properties: [{ id: 'password', type: 'password' }],
  }).behavior[0].defaultSetValueSettings,
  undefined,
);
assert.deepEqual(
  defaultProperties([{ id: 'a', type: 'fieldset', properties: [{ id: 'b', type: 'switch', default: true }] }]),
  { a: { b: true } },
);
function execute(source: string, bindings: any = {}) {
  const context: any = {
    exports: {},
    btoa,
    atob,
    setTimeout,
    clearTimeout,
    validateObjectDraft,
    managementSecrets,
    maskManagementText,
    ...bindings,
  };
  vm.runInNewContext(
    ts.transpileModule(source.replace(/^\s*import[\s\S]*?;\r?\n/gm, ''), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    context,
  );
  return context;
}
function component(file: string, names: string[], bindings: any = {}) {
  const d = parse(fs.readFileSync(file, 'utf8')).descriptor;
  const hooks: any = { watches: [], unmount: [] };
  const context = execute(d.scriptSetup!.content + `\nexports.handlers={${names.join(',')}};`, {
    ref: (value: any) => ({ value }),
    computed: (getter: any) => ({
      get value() {
        return getter();
      },
    }),
    watch: (...args: any[]) => hooks.watches.push(args),
    onBeforeUnmount: (fn: any) => hooks.unmount.push(fn),
    onMounted: () => {},
    defineProps: () => ({}),
    defineEmits: () => () => {},
    defineExpose: () => {},
    ManagementSession,
    cloneDraft,
    ...bindings,
  });
  return { handlers: context.exports.handlers, hooks };
}
const writes: any[] = [];
const attributes: Record<string, any> = { SHARED_SCOPE: {}, SERVER_SCOPE: {}, CLIENT_SCOPE: {} };
const moduleRequests: any[] = [];
const moduleApi = execute(fs.readFileSync('src/api/tb/scadaModule.ts', 'utf8'), {
  defHttp: {
    get: async (config: any) => {
      moduleRequests.push(config);
      return 'export const twice=x=>x*2;';
    },
  },
}).exports;
assert.throws(() => moduleApi.scadaModulePath('https://example.invalid/module.js'));
assert.throws(() => moduleApi.scadaModulePath('/api/resource/js_module/tenant/%2e%2e'));
const modules = await moduleApi.scadaModules({
  body: 'return math.twice(data);',
  modules: { math: 'tb-resource;/api/resource/js_module/tenant/test.js' },
});
assert.equal(moduleRequests[0].url, '/api/resource/js_module/tenant/test.js');
assert(modules.math.includes('twice'));
const gateway = component(
  'src/views/tb/gateway/index.vue',
  [
    'gatewayId',
    'shared',
    'server',
    'writeConnector',
    'client',
    'read',
    'connectorRows',
    'connectorColumns',
    'protocol',
    'legacy',
  ],
  {
    connectorNames,
    gatewayConnectorRows,
    gatewayRecord,
    connectorFilename,
    changeLegacyConnector,
    connectorDefault,
    gatewayGeneralDefaults,
    decodeGateway,
    encodeGateway,
    latestValues,
    isVideoProfile: () => false,
    connectorTypes: [],
    Scope: { SHARED_SCOPE: 'SHARED_SCOPE', SERVER_SCOPE: 'SERVER_SCOPE', CLIENT_SCOPE: 'CLIENT_SCOPE' },
    EntityType: { DEVICE: 'DEVICE' },
    location: { hostname: 'localhost' },
    saveDeviceAttributes: async (id: any, scope: any, data: any) => {
      writes.push({ scope, data });
      Object.assign(attributes[scope], data);
    },
    deleteDeviceAttributes: async (id: any, scope: any, keys: any) => writes.push({ scope, keys }),
    getAttributesByScope: async (_: any, scope: any) =>
      Object.entries(attributes[scope]).map(([key, value]) => ({ key, value })),
    getLatestTimeseries: async () => ({}),
  },
).handlers;
gateway.gatewayId.value = id;
gateway.shared.value = { active_connectors: ['old'], old: { name: 'old' } };
gateway.server.value = { inactive_connectors: [] };
await gateway.writeConnector(0, { name: 'new', type: 'mqtt', configurationJson: {} }, false, 'old', true);
assert.equal(writes[0].scope, 'SERVER_SCOPE');
assert(writes[0].data.new);
assert.equal(writes.at(-1).keys[0], 'old');
assert.equal(writes[1].data.active_connectors.length, 0);
assert.equal(writes[2].data.inactive_connectors[0], 'new');
gateway.client.value.new = JSON.stringify({ ts: 5 });
assert.equal(gateway.connectorColumns[3].customRender({ record: { name: 'new', ts: 5 } }), '版本已回报');
const pairLegacy = {
  thingsboard: {
    thingsboard: {},
    connectors: ['a', 'b'].map((name) => ({ name, type: 'mqtt', configuration: name + '.json' })),
  },
  mqtt: ['a', 'b'].map((name) => ({ name, config: { value: 1 } })),
};
attributes.CLIENT_SCOPE.current_configuration = encodeGateway(pairLegacy);
attributes.SHARED_SCOPE.configuration = encodeGateway(pairLegacy);
gateway.protocol.value = 'legacy';
await gateway.read(0);
await gateway.writeConnector(
  0,
  { name: 'a', type: 'mqtt', configuration: 'a.json', configurationJson: { value: 2 } },
  true,
  'a',
  true,
);
await gateway.writeConnector(
  0,
  { name: 'b', type: 'mqtt', configuration: 'b.json', configurationJson: { value: 2 } },
  true,
  'b',
  true,
);
const lastLegacy = decodeGateway(attributes.SHARED_SCOPE.configuration);
assert.equal(lastLegacy.mqtt.find((c: any) => c.name === 'a').config.value, 2);
assert.equal(lastLegacy.mqtt.find((c: any) => c.name === 'b').config.value, 2);
assert.equal(gateway.client.value.current_configuration.mqtt[0].config.value, 1);
const webForm = component(
  'src/views/tb/notification/template/deliveryMethod/web.vue',
  ['setConfigFieldsValue', 'formState'],
  {
    reactive: (value: any) => value,
    mergeConfig,
    useI18n: () => ({ t: (v: any) => v }),
  },
).handlers;
await webForm.setConfigFieldsValue({ additionalConfig: null });
assert.equal(webForm.formState.additionalConfig.icon.enabled, false);
assert.equal(webForm.formState.additionalConfig.actionButtonConfig.enabled, false);
const partialWeb = { additionalConfig: { actionButtonConfig: { enabled: true, dashboardId: id, extension: 8 } } };
await webForm.setConfigFieldsValue(partialWeb);
assert.equal(webForm.formState.additionalConfig.icon.enabled, false);
assert.equal(webForm.formState.additionalConfig.actionButtonConfig.extension, 8);
webForm.formState.additionalConfig.actionButtonConfig.extension = 9;
assert.equal(partialWeb.additionalConfig.actionButtonConfig.extension, 8);
const dynamic = component('src/views/tb/scadaSymbol/DynamicProperties.vue', ['inactive', 'arrayEntry'], {
  defineOptions: () => {},
  defineProps: () => ({ value: { enabled: true, off: false }, conditions: {} }),
}).handlers;
assert.equal(dynamic.inactive({ disableOnProperty: 'enabled' }), false);
assert.equal(dynamic.inactive({ disableOnProperty: 'off' }), true);
assert.equal(
  dynamic.arrayEntry({ condition: 'return model.enabled;', disableOnProperty: 'enabled', arrayItemType: 'fieldset' })
    .condition,
  undefined,
);
const colorContext: any = {};
colorContext.window = colorContext;
vm.runInNewContext(fs.readFileSync('src/views/tb/scadaSymbol/runtime/tinycolor.js', 'utf8'), colorContext);
vm.runInNewContext(fs.readFileSync('src/views/tb/scadaSymbol/runtime/colors.js', 'utf8'), colorContext);
const color = colorContext.SCADAColor.fromSettings({
  type: 'range',
  color: 'blue',
  rangeList: {
    advancedMode: false,
    range: [
      { from: 0, to: 10, color: 'red' },
      { from: 10, to: 10, color: 'green' },
    ],
  },
});
color.update(9);
assert.equal(color.color, 'red');
color.update(10);
assert.equal(color.color, 'green');
color.update(11);
assert.equal(color.color, 'blue');
const gradient = colorContext.SCADAColor.fromSettings({
  type: 'gradient',
  color: 'blue',
  gradient: { gradient: ['#000000', '#ffffff'], minValue: 0, maxValue: 100 },
});
gradient.update(50);
assert.equal(gradient.color, 'rgb(127, 127, 127)');
const functional = colorContext.SCADAColor.fromSettings({
  type: 'function',
  color: 'blue',
  colorFunction: "return value ? tinycolor.mix('blue','red',100).toHexString() : '';",
});
functional.update(true);
assert.equal(functional.color, '#ff0000');
functional.update(false);
assert.equal(functional.color, 'blue');
assert.throws(() =>
  colorContext.SCADAColor.fromSettings({
    type: 'gradient',
    gradient: { advancedMode: true, gradientAdvanced: [{ source: { type: 'latestKey' }, color: 'red' }] },
  }),
);
const bindingWrites: any[] = [];
let completeWrite!: () => void;
const bindingSave = new Promise<void>((resolve) => (completeWrite = resolve));
let video = false;
const scada = component(
  'src/views/tb/scadaSymbol/detail.vue',
  [
    'onAction',
    'pendingAction',
    'live',
    'allowActions',
    'performAction',
    'cancelAction',
    'sandbox',
    'previewMetadata',
    'bindings',
    'binding',
    'busy',
    'rpc',
  ],
  {
    useRoute: () => ({ params: { type: 'tenant', key: 'test.svg' } }),
    useUserStore: () => ({ getUserInfo: { authority: 'TENANT_ADMIN' } }),
    scadaBindingPlan,
    isVideoProfile: (p: any) => p.name === 'camera',
    getDeviceById: async () => ({ deviceProfileId: { id } }),
    getDeviceProfileById: async () => ({ name: video ? 'camera' : 'default' }),
    saveEntityAttributesV1: (entity: any, scope: any, data: any) => {
      bindingWrites.push({ entity, scope, data });
      return bindingSave;
    },
    rpcSendTwoway: async () => null,
  },
).handlers;
scada.binding.value = entity;
scada.sandbox.value = { actionResult: () => {}, convert: async (_direction: any, value: any) => value };
scada.previewMetadata.value = { behavior: [{ id: 'set', type: 'action' }] };
scada.bindings.value = {
  set: {
    action: 'SET_ATTRIBUTE',
    setAttribute: { key: 'enabled', scope: 'SERVER_SCOPE' },
    valueToData: { type: 'VALUE' },
  },
};
const action = { behaviorId: 'set', requestId: 'test', generation: 1, value: false };
scada.onAction(action);
assert.equal(bindingWrites.length, 0);
assert.equal(scada.pendingAction.value, undefined);
scada.live.value = true;
scada.allowActions.value = true;
scada.onAction(action);
assert(scada.pendingAction.value);
assert.equal(bindingWrites.length, 0);
const submitting = scada.performAction();
await scada.performAction();
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(bindingWrites.length, 1);
assert.equal(bindingWrites[0].data.enabled, false);
scada.cancelAction();
assert(scada.pendingAction.value);
completeWrite();
await submitting;
assert.equal(scada.pendingAction.value, undefined);
video = true;
scada.onAction(action);
await scada.performAction();
assert.equal(bindingWrites.length, 1, '摄像头禁止普通属性写入');
assert.equal(await scada.rpc({ method: 'get', requestTimeout: 5000 }, null, 0), null, '空RPC响应也是有效响应');
let init: any;
const template = component(
  'src/views/tb/notification/template/form.vue',
  ['confirmLoading', 'handleSubmit', 'record', 'currentStep', 'next', 'deliverMethodWebForm', 'onOpenChange'],
  {
    usePermission: () => ({ hasPermission: () => false }),
    useI18n: () => ({ t: (s: any) => s }),
    useUserStore: () => ({ getUserInfo: {} }),
    useMessage: () => ({ showMessage: () => {} }),
    unref: (x: any) => x,
    router: { currentRoute: { value: { meta: {} } } },
    Authority: { SYS_ADMIN: 'SYS_ADMIN' },
    NotificationType: { GENERAL: 'GENERAL' },
    NOTIFICATION_TYPE_OPTIONS: [],
    useForm: () => [
      () => {},
      {
        resetFields: async () => {},
        setFieldsValue: async () => {},
        updateSchema: async () => {},
        getFieldsValue: () => ({}),
        validate: async () => ({ name: 'x' }),
      },
    ],
    useModalInner: (handler: any) => {
      init = handler;
      return [() => {}, { setModalProps: () => {}, closeModal: () => {} }];
    },
    nextTick: async () => {},
    getNotificationTemplateById: async () => {
      throw new Error('readfailed');
    },
    mergeDeliveryTemplates,
    saveNotificationTemplate: async () => {
      throw new Error('should not save');
    },
  },
).handlers;
await init({ id: { id: 'bad' } });
assert.equal(template.confirmLoading.value, false);
await template.handleSubmit();
assert.equal(template.currentStep.value, 0);
let resolveNext!: (x: any) => void;
template.deliverMethodWebForm.value = {
  setFieldsValue: () => {},
  validate: () => new Promise((done) => (resolveNext = done)),
};
await init({});
template.currentStep.value = 1;
const next = template.next();
template.onOpenChange(false);
resolveNext(undefined);
await next;
assert.equal(template.currentStep.value, 0);
for (const root of [
  'src/views/tb/aiModel',
  'src/views/tb/edge',
  'src/views/tb/gateway',
  'src/views/tb/mobile',
  'src/views/tb/statistics',
  'src/views/tb/versionControl',
  'src/views/tb/scadaSymbol',
]) {
  for (const entry of fs
    .readdirSync(root, { withFileTypes: true })
    .filter((v) => v.isFile() && v.name.endsWith('.vue'))) {
    const file = root + '/' + entry.name,
      d = parse(fs.readFileSync(file, 'utf8'), { filename: file }).descriptor;
    assert.equal(
      compileTemplate({ source: d.template?.content || '', filename: file, id: file }).errors.length,
      0,
      file,
    );
    compileScript(d, { id: file });
  }
}
// 使用本机独立Headless进程验证实际隔离策略，不连接项目后端、不改变共享服务。
const browser = process.env.SCADA_BROWSER_PATH;
if (browser) {
  const nativeSvg = fs.readFileSync(
    '../backend/application/src/main/data/json/system/scada_symbols/bottom-flow-meter.svg',
    'utf8',
  );
  const nativeMetadata = JSON.parse(nativeSvg.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)![1]);
  const metadata: any = {
    ...nativeMetadata,
    title: 'probe',
    widgetSizeX: 3,
    widgetSizeY: 3,
    tags: [...nativeMetadata.tags, { tag: 'probeLabel' }, { tag: 'probeRect' }],
    behavior: [...nativeMetadata.behavior, { id: 'probe', name: 'probe', type: 'action', valueType: 'JSON' }],
    properties: [
      ...nativeMetadata.properties,
      { id: 'enabled', type: 'switch' },
      { id: 'off', type: 'switch' },
      { id: 'dependent', type: 'text', disableOnProperty: 'enabled' },
      { id: 'blocked', type: 'text', disableOnProperty: 'off' },
      {
        id: 'items',
        type: 'array',
        arrayItemType: 'fieldset',
        condition: 'return model.enabled;',
        properties: [{ id: 'label', type: 'text' }],
      },
    ],
  };
  const source = fs.readFileSync('src/views/tb/scadaSymbol/Sandbox.vue', 'utf8');
  for (const p of metadata.properties.slice(nativeMetadata.properties.length)) {
    p.name = p.id;
    for (const child of p.properties || []) child.name = child.id;
  }
  const sandbox = component('src/views/tb/scadaSymbol/Sandbox.vue', ['rebuild', 'srcdoc'], {
    crypto: crypto.webcrypto,
    defineProps: () => ({ svg: '', metadata, values: {}, properties: {} }),
    svgLibrary: fs.readFileSync('node_modules/@svgdotjs/svg.js/dist/svg.min.js', 'utf8'),
    animations: fs.readFileSync('src/views/tb/scadaSymbol/runtime/animations.js', 'utf8'),
    units: fs.readFileSync('src/views/tb/scadaSymbol/runtime/units.js', 'utf8'),
    tinycolor: fs.readFileSync('src/views/tb/scadaSymbol/runtime/tinycolor.js', 'utf8'),
    colors: fs.readFileSync('src/views/tb/scadaSymbol/runtime/colors.js', 'utf8'),
    runtime: fs
      .readFileSync('src/views/tb/scadaSymbol/runtime/runtime.js', 'utf8')
      .replace('}catch{if(data.type', '}catch(error){if(data.type')
      .replace("message:'沙箱初始化或函数执行失败'", 'message:String(error.stack)'),
    materialFont:
      'data:font/ttf;base64,' + fs.readFileSync('src/assets/scada/MaterialIcons-Regular.ttf').toString('base64'),
    window: { addEventListener: () => {}, removeEventListener: () => {} },
  }).handlers;
  sandbox.rebuild();
  sandbox.srcdoc.value = sandbox.srcdoc.value.replace(
    'document.body.append(f);',
    "document.body.append(f);addEventListener('securitypolicyviolation',e=>{if(e.effectiveDirective==='frame-src')parent.postMessage({type:'navigationBlocked',uri:e.blockedURI},'*');});",
  );
  const originalSvg = nativeSvg.replace(
    '</svg>',
    '<text tb:tag="probeLabel" x="1" y="20">before</text><rect tb:tag="probeRect" width="20" height="20" onload="window.bad=true"/><metadata xmlns="https://example.invalid/meta"><note>keep</note></metadata><a href="https://example.invalid"><circle id="kept" r="2"/></a><script>window.bad=true</script></svg>',
  );
  metadata.stateRenderFunction = `const report={rtcBlocked:typeof RTCPeerConnection==='undefined'};try{parent.document.body;report.crossOrigin=false;}catch{report.crossOrigin=true;}try{localStorage.getItem('fake');report.storage=false;}catch{report.storage=true;}report.unit=ctx.api.convertUnitValue(0,{from:'°C',IMPERIAL:'°F'});ctx.api.text(ctx.tags.probeLabel,'after');report.text=ctx.tags.probeLabel[0].text();report.svgJs=typeof ctx.tags.probeRect[0].remember==='function';ctx.api.cssAnimate(ctx.tags.probeRect[0],100).rotate(10).loop(2);report.animation=!!ctx.api.cssAnimation(ctx.tags.probeRect[0]);report.bad=!!window.bad;fetch('https://example.invalid/csp-probe').then(()=>report.fetchBlocked=false,()=>report.fetchBlocked=true).finally(()=>{report.nativeColor=ctx.tags.background[0].attr('fill');ctx.api.callAction(null,'probe',report);});`;
  const propertyValues = {
    ...defaultProperties(metadata.properties),
    enabled: true,
    off: false,
    items: [{ label: 'entry' }],
    backgroundColor: {
      type: 'range',
      color: 'blue',
      rangeList: { advancedMode: false, range: [{ from: 0, to: 100, color: '#ff0000' }] },
    },
  };
  const valueDefaults = Object.fromEntries(
    metadata.behavior
      .filter((b: any) => b.type === 'value')
      .map((b: any) => [b.id, b.defaultGetValueSettings?.defaultValue]),
  );
  valueDefaults.value = 30;
  const helper = ts.transpileModule(
    fs.readFileSync('src/utils/tb/scada.ts', 'utf8').replace(/^\s*import[\s\S]*?;\r?\n/gm, ''),
    { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
  ).outputText;
  const inner = JSON.stringify(sandbox.srcdoc.value).replace(/</g, '\\u003c');
  const host = `const exports={};const cloneDraft=x=>x===undefined?x:JSON.parse(JSON.stringify(x));${helper}
const f=document.createElement("iframe");f.sandbox="allow-scripts";f.srcdoc=${inner};const meta=${JSON.stringify(metadata).replace(/</g, '\\u003c')};let initialized=false, report={},moduleValue;
const finish=()=>{if(report.text && moduleValue===42 && report.navigationBlocked)document.getElementById("result").textContent=JSON.stringify({...report,moduleValue});};
addEventListener("message",e=>{try{if(e.source!==f.contentWindow)return;const d=e.data;if(d.type==="ready"&&d.bootstrap&&!initialized){initialized=true;f.contentWindow.postMessage({type:"init",channel:d.channel,generation:d.generation,svg:exports.sanitizeSymbol(${JSON.stringify(originalSvg)}),metadata:exports.frameMetadata(meta),values:${JSON.stringify(valueDefaults)},properties:${JSON.stringify(propertyValues)},unitSystem:"IMPERIAL"},"*");}
if(d.type==="ready"&&!d.bootstrap)f.contentWindow.postMessage({type:"convert",channel:d.channel,generation:d.generation,direction:"read",value:21,requestId:"module-test",valueType:"DOUBLE",setting:{type:"FUNCTION",dataToValueFunction:{body:"setTimeout(()=>{try{location.href='https://example.invalid/navigation-probe';}catch{}},50);return math.twice(data);",modules:{math:"test"}}},modules:{math:"export const twice=x=>x*2;"}},"*");
if(d.type==="action"){const m={...meta,extension:{text:"]]>"}};const round=exports.symbolMetadata(exports.serializeSymbol(exports.sanitizeSymbol(${JSON.stringify(originalSvg)}),m));const safeXml=exports.sanitizeSymbol(${JSON.stringify(originalSvg)}), doc=new DOMParser().parseFromString(safeXml,"image/svg+xml");report={...report,...d.value,roundtrip:round.extension.text==="]]>",xmlPreserved:!!doc.getElementById("kept")&&doc.getElementsByTagName("note")[0]?.textContent==="keep"};finish();}
if(d.type==="conditions"){report.conditions=d.conditions;}if(d.type==="converted"){moduleValue=d.value;finish();}if(d.type==="navigationBlocked"){report.navigationBlocked=d.uri.includes("example.invalid");finish();}if(d.type==="error")document.getElementById("result").textContent=JSON.stringify({error:d.message});}catch(error){document.getElementById("result").textContent=JSON.stringify({error:String(error.stack)});}});document.body.append(f);`;
  const html =
    '<!doctype html><html><head><meta charset="utf-8"></head><body><pre id="result">pending</pre><script>' +
    host.replace(/<\/script/gi, '<\\/script') +
    '</script></body></html>';
  const harness = 'node_modules/.cache/scada-isolation.html';
  fs.writeFileSync(harness, html);
  const profile = 'node_modules/.cache/scada-browser-' + Date.now();
  const path = fs.realpathSync(harness),
    dir = process.cwd() + '/' + profile;
  const child = spawn(
    browser,
    [
      '--headless=new',
      '--disable-background-networking',
      '--disable-sync',
      '--no-first-run',
      '--disable-extensions',
      '--disable-component-update',
      '--no-default-browser-check',
      '--user-data-dir=' + dir,
      '--remote-debugging-port=0',
      'file:///' + path.replaceAll('\\', '/'),
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  let ws: any, result: any;
  try {
    const portFile = dir + '/DevToolsActivePort',
      deadline = Date.now() + 15000;
    while (!fs.existsSync(portFile) && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
    assert(fs.existsSync(portFile), '独立Chrome调试端口未启动');
    const port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
    const targets: any = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const target = targets.find((t: any) => t.type === 'page');
    ws = new (globalThis as any).WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', reject);
    });
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const value: any = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('浏览器验证超时')), 15000);
      ws.addEventListener('message', (event: any) => {
        const data = JSON.parse(event.data);
        if (data.id === 1) {
          clearTimeout(timer);
          resolve(data);
        }
      });
      ws.send(
        JSON.stringify({
          id: 1,
          method: 'Runtime.evaluate',
          params: {
            awaitPromise: true,
            returnByValue: true,
            expression:
              "new Promise(resolve=>{const start=Date.now();const timer=setInterval(()=>{const text=document.getElementById('result')?.textContent || '';if(text.startsWith('{')||Date.now()-start>10000){clearInterval(timer);resolve(text);}},100);})",
          },
        }),
      );
    });
    assert(!value.error && !value.result?.exceptionDetails, JSON.stringify(value));
    result = JSON.parse(value.result?.result?.value || '{}');
  } finally {
    if (ws?.readyState === 1) ws.send(JSON.stringify({ id: 9999, method: 'Browser.close' }));
    ws?.close();
    child.kill();
  }
  assert.equal(result.error, undefined, JSON.stringify(result));
  assert.equal(result.crossOrigin, true);
  assert.equal(result.rtcBlocked, true);
  assert.equal(result.storage, true);
  assert.equal(result.fetchBlocked, true);
  assert.equal(result.svgJs, true);
  assert.equal(result.animation, true);
  assert.equal(result.unit, 32);
  assert.equal(result.text, 'after');
  assert.equal(result.bad, false);
  assert.equal(result.roundtrip, true);
  assert.equal(result.moduleValue, 42);
  assert.equal(result.navigationBlocked, true);
  assert.equal(result.xmlPreserved, true);
  assert.equal(result.nativeColor, '#ff0000');
  assert.equal(result.conditions.dependent.disabled, false);
  assert.equal(result.conditions.blocked.disabled, true);
  assert.equal(result.conditions['items.0.entry'].visible, true);
  assert(source.includes('frame-src blob:'));
  console.log('SCADA 实际浏览器隔离/导航/网络/动画/单位/元数据往返验证通过');
} else console.log('未设置 SCADA_BROWSER_PATH，浏览器隔离验证未执行');
console.log('tb43Stage3Management 验证通过');
