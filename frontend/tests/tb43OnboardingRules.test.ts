import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import {
  cloneDraft,
  cloneRuleNode,
  serializeRuleGraph,
  freshRuleChainExport,
  convertLegacyConnections,
  mergeNodeConfiguration,
} from '../src/utils/tb/ruleGraph';
import {
  credentialDraft,
  serializeCredentials,
  newCredentialDraft,
  deviceTransportSchema,
  mergeDeviceDraft,
  isVideoProfile,
  rpcRequest,
} from '../src/utils/tb/deviceOnboarding';
import { completeNodeSchema } from '../src/utils/tb/nodeSchemas';
import { validateSchema } from '../src/utils/tb/schema';
import { otaInfoRequest } from '../src/utils/tb/otaPackage';

const node = {
  id: { id: 'n1' },
  version: 9,
  type: 'org.Unknown',
  name: 'Unknown',
  configurationVersion: 0,
  queueName: 'Custom',
  singletonMode: false,
  configuration: { nested: { extension: true } },
  additionalInfo: { extension: 'keep' },
};
const original: any = {
  version: 17,
  ruleChainId: { id: 'chain' },
  extension: { keep: true },
  nodes: [node, { ...cloneDraft(node), id: { id: 'n2' } }],
  firstNodeIndex: 0,
  connections: [],
  ruleChainConnections: [],
};
const cell = (id: string, data: any, x = 0) => ({
  id,
  shape: 'rule-chain-node',
  position: { x, y: 30 },
  data: { data },
});
const edge = (from: string, to: string, labels?: string[]) => ({
  shape: 'rule-edge',
  source: { cell: from },
  target: { cell: to },
  data: labels ? { labels } : {},
});
const cells = [
  cell('a', node),
  cell('b', original.nodes[1], 200),
  edge('input', 'a'),
  edge('a', 'b', ['Success / Failure', '特殊标签']),
];
const saved = serializeRuleGraph(original, cells, 'input');
assert.equal(saved.version, 17);
assert.equal(saved.extension.keep, true);
assert.equal(saved.nodes[0].queueName, 'Custom');
assert.equal(saved.nodes[0].configurationVersion, 0);
assert.equal(saved.nodes[0].additionalInfo.layoutX, 0);
assert.equal(saved.connections[0].type, 'Success / Failure');
assert.equal(saved.nodes[0].nodeId, undefined);
assert.equal((node.additionalInfo as any).layoutX, undefined, '序列化不得修改原节点');
assert.throws(() => serializeRuleGraph(original, [...cells, edge('input', 'b')], 'input'), /只能连接一个/);
assert.throws(() => serializeRuleGraph(original, [...cells, edge('b', 'a', ['Success'])], 'input'), /循环/);
assert.throws(
  () => serializeRuleGraph(original, [cell('a', node), edge('a', 'missing', ['Success'])], 'input'),
  /无效/,
);
assert.throws(() => serializeRuleGraph(original, [cell('a', node), cell('b', node), edge('a', 'b')], 'input'), /标签/);
const copied = cloneRuleNode(node);
assert.equal(copied.id, undefined);
assert.equal(copied.version, undefined);
assert.equal(copied.configurationVersion, 0);
assert.equal(copied.queueName, 'Custom');
copied.configuration.nested.extension = false;
assert.equal(node.configuration.nested.extension, true);
const exported = freshRuleChainExport(
  {
    ruleChain: {
      id: { id: 'old' },
      name: 'Old',
      version: 11,
      root: true,
      tenantId: { id: 'tenant' },
      firstRuleNodeId: { id: 'node' },
    },
    metadata: original,
  },
  'Copy',
);
assert.equal(exported.ruleChain.name, 'Copy');
assert.equal(exported.ruleChain.root, false);
assert.equal(exported.ruleChain.version, undefined);
assert.equal(exported.metadata.version, undefined);
assert.equal(exported.metadata.nodes[0].id, undefined);
assert.equal(exported.metadata.nodes[0].configurationVersion, 0);
assert.throws(
  () => freshRuleChainExport({ ruleChain: { name: 'bad' }, metadata: { nodes: [], firstNodeIndex: 9 } }),
  /索引/,
);
assert.throws(
  () =>
    freshRuleChainExport({
      ruleChain: { name: 'cycle' },
      metadata: {
        nodes: [node, node],
        connections: [
          { fromIndex: 0, toIndex: 1, type: 'Success' },
          { fromIndex: 1, toIndex: 0, type: 'Failure' },
        ],
      },
    }),
  /循环/,
  '导入前必须阻止循环连接，避免先创建空链',
);
const legacy = convertLegacyConnections(
  {
    ...original,
    ruleChainConnections: [
      {
        fromIndex: 0,
        type: 'Success',
        targetRuleChainId: { id: 'target' },
        additionalInfo: { layoutX: 550, extension: 1 },
      },
    ],
  },
  { forwardMsgToDefaultRuleChain: false },
  1,
);
assert.equal(legacy.nodes.length, 3);
assert.equal(legacy.nodes[2].configuration.ruleChainId, 'target');
assert.equal(legacy.nodes[2].configurationVersion, 1);
assert.equal(legacy.nodes[2].additionalInfo.extension, 1);
assert.equal(legacy.connections[0].toIndex, 2);
assert.equal(legacy.ruleChainConnections.length, 0);
assert.equal(
  mergeNodeConfiguration({ nested: { known: 1, extension: 2 } }, { nested: { known: 3 } }).nested.extension,
  2,
);
assert.equal(mergeNodeConfiguration({ type: 'OLD', password: 'old' }, { type: 'NEW', key: 'new' }).password, undefined);

let draft = newCredentialDraft('MQTT_BASIC');
draft.mqtt.clientId = 'client';
let credential = serializeCredentials(draft, {
  id: { id: 'creds' },
  version: 8,
  deviceId: { id: 'device' },
  extension: 1,
});
assert.equal(credential.credentialsId, null);
assert.equal(credential.version, 8);
assert.equal(credential.extension, 1);
assert.equal(JSON.parse(credential.credentialsValue).clientId, 'client');
draft.mqtt.password = 'pw';
assert.throws(() => serializeCredentials(draft), /用户名/);
draft.mqtt.userName = 'user';
assert.equal(JSON.parse(serializeCredentials(draft).credentialsValue).password, 'pw');
assert.throws(() => serializeCredentials(newCredentialDraft('MQTT_BASIC')), /至少/);
draft = newCredentialDraft();
draft.credentialsId = 'token';
assert.equal(serializeCredentials(draft).credentialsValue, null);
draft = newCredentialDraft('LWM2M_CREDENTIALS');
draft.lwm2m.client.endpoint = 'endpoint';
assert.equal(JSON.parse(serializeCredentials(draft).credentialsValue).client.securityConfigClientMode, 'NO_SEC');
draft.lwm2m.client = { endpoint: 'end', securityConfigClientMode: 'PSK', identity: 'id', key: '0'.repeat(32) };
draft.lwm2m.bootstrap.bootstrapServer = {
  securityMode: 'PSK',
  clientPublicKeyOrId: 'bs-id',
  clientSecretKey: 'a'.repeat(64),
};
assert.equal(
  JSON.parse(serializeCredentials(draft).credentialsValue).bootstrap.bootstrapServer.clientSecretKey.length,
  64,
);
draft.lwm2m.client.key = 'ff';
assert.throws(() => serializeCredentials(draft), /32/);
draft.lwm2m.client.key = '0'.repeat(32);
draft.lwm2m.client.identity = 'NO_SEC';
assert.throws(() => serializeCredentials(draft), /标识/);
assert.equal(
  credentialDraft({ credentialsType: 'MQTT_BASIC', credentialsValue: '{"clientId":"x","custom":1}' }).mqtt.custom,
  1,
);
const merged = mergeDeviceDraft(
  {
    version: 22,
    deviceData: { thingModelDefine: { keep: 1 }, transportConfiguration: { type: 'MQTT' } },
    additionalInfo: { lastConnectedGateway: 'gateway', longitude: 0 },
    firmwareId: { id: 'fw' },
  },
  { name: 'New', additionalInfo: { description: 'updated' } },
  { type: 'SNMP', host: 'host', community: 'public', port: 161, protocolVersion: 'V2C' },
);
assert.equal(merged.version, 22);
assert.equal(merged.deviceData.thingModelDefine.keep, 1);
assert.equal(merged.firmwareId.id, 'fw');
assert.equal(merged.additionalInfo.lastConnectedGateway, 'gateway');
assert.equal(validateSchema(merged.deviceData.transportConfiguration, deviceTransportSchema('SNMP')).length, 0);
assert.equal(
  validateSchema({ ...merged.deviceData.transportConfiguration, port: 0 }, deviceTransportSchema('SNMP')).length,
  1,
);
assert.equal(isVideoProfile({ systemType: 'MONITOR' }), true);
assert.equal(isVideoProfile({ profileData: { systemType: 'MONITOR' } }), true);
assert.equal(isVideoProfile({ name: 'camera' }), true);
assert.equal(isVideoProfile({ name: 'monitor' }), false);
const request = rpcRequest(
  {
    method: 'set-1',
    params: '[1,false]',
    persistent: true,
    retries: 4,
    timeout: 5000,
    expirationTime: 200,
    additionalInfo: '{"extra":true}',
  },
  100,
);
assert.equal(request.persistent, true);
assert.equal(request.retries, 4);
assert.equal(request.expirationTime, 200);
assert.deepEqual(request.params, [1, false]);
assert.throws(() => rpcRequest({ method: 'x', expirationTime: 90 }, 100), /过期/);
assert.equal(completeNodeSchema('TbAwsLambdaNode', {}).secretKey.kind, 'secret');
assert.equal(completeNodeSchema('TbSnsNode', {}).secretAccessKey.kind, 'secret');
assert.equal(completeNodeSchema('TbAzureIotHubNode', {}).credentials.fields!.type.options!.includes('SAS'), true);

const calls: any[] = [];
const http = Object.fromEntries(
  ['get', 'post', 'postJson', 'delete'].map((method) => [
    method,
    (config: any) => {
      calls.push({ method, config });
      return Promise.resolve({});
    },
  ]),
);
function api(file: string) {
  const source = fs.readFileSync(file, 'utf8').replace(/^\s*import[\s\S]*?;\r?\n/gm, '');
  const context: any = { exports: {}, defHttp: http };
  vm.runInNewContext(
    ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
    context,
  );
  return context.exports;
}
const rules = api('src/api/tb/ruleChain.ts');
await rules.setDefaultRuleChain('name');
assert.equal(calls.at(-1).config.data.name, 'name');
assert.equal(calls.at(-1).config.params, undefined);
await rules.saveRuleChainMetaData({ version: 5 }, false);
assert.equal(calls.at(-1).config.params.updateRelated, false);
await rules.setEdgeTemplateRoot('id');
assert.equal(calls.at(-1).config.url, '/api/ruleChain/id/edgeTemplateRoot');
await rules.autoAssignRuleChain('id', false);
assert.equal(calls.at(-1).method, 'delete');
await rules.importRuleChains({ ruleChains: [] }, true);
assert.equal(calls.at(-1).config.params.overwrite, true);
const devices = api('src/api/tb/device.ts');
await devices.claimDevice('a/b #');
assert.equal(calls.at(-1).config.url, '/api/customer/device/a%2Fb%20%23/claim');
assert.equal(Object.keys(calls.at(-1).config.data).length, 0);
await devices.reClaimDevice('a/b');
assert.equal(calls.at(-1).config.url, '/api/customer/device/a%2Fb/claim');
await devices.getDeviceConnectivity('id');
assert.equal(calls.at(-1).config.url, '/api/device-connectivity/id');
await devices.downloadGatewayCompose('id');
assert.equal(calls.at(-1).config.responseType, 'blob');
const descriptors = api('src/api/tb/componentDescriptor.ts');
await descriptors.getComponentDescriptorByClazz('clazz');
assert.equal(calls.at(-1).config.url, '/api/component/clazz');

// Run the actual provisioning component to prove X.509 PEM is persisted in the backend field.
const provisionSource = parse(
  fs.readFileSync('src/views/tb/deviceProfile/provisionForm.vue', 'utf8'),
).descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '');
let provision: any;
vm.runInNewContext(
  ts.transpileModule(provisionSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText,
  {
    ref: (value: any) => ({ value }),
    computed: (fn: any) => ({
      get value() {
        return fn();
      },
    }),
    cloneDraft,
    validateSchema,
    randomDeviceSecret: () => 'generated',
    defineExpose: (v: any) => {
      provision = v;
    },
  },
);
const config = {
  type: 'X509_CERTIFICATE_CHAIN',
  provisionDeviceSecret: 'PEM',
  certificateRegExPattern: '(.*)',
  allowCreateNewDevicesByX509Certificate: true,
  extension: 1,
};
provision.setFieldsValue(config);
assert.equal((await provision.validate()).provisionDeviceSecret, 'PEM');
assert.equal((await provision.validate()).certificateValue, undefined);
assert.equal((await provision.validate()).extension, 1);
provision.setFieldsValue({
  type: 'ALLOW_CREATE_NEW_DEVICES',
  provisionDeviceKey: 'old',
  provisionDeviceSecret: 'old-secret',
});
assert.equal((await provision.validate()).provisionDeviceSecret, 'old-secret');
provision.resetFields();
assert.equal(provision.getFieldsValue().type, 'DISABLED');
assert.equal(provision.getFieldsValue().provisionDeviceSecret, undefined);

// Execute the node modal draft lifecycle, not just a mirror of its serializer.
const modalDescriptor = {
  clazz: 'org.Unknown',
  name: 'Unknown',
  clusteringMode: 'USER_PREFERENCE',
  configurationVersion: 4,
  configurationDescriptor: { nodeDefinition: { defaultConfiguration: { nested: { default: 1 } } } },
};
const nodeSource = parse(fs.readFileSync('src/views/tb/ruleChain/flow/nodeForm.vue', 'utf8'))
  .descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '')
  .replace(/import\.meta\.glob\([\s\S]*?\);/, '{};');
let openNode: any;
const emitted: any[] = [];
const nodeContext: any = {
  exports: {},
  ref: (value: any) => ({ value }),
  reactive: (value: any) => value,
  computed: (fn: any) => ({
    get value() {
      return fn();
    },
  }),
  defineComponent: (v: any) => v,
  getCurrentInstance: () => null,
  provide: () => {},
  onBeforeUnmount: () => {},
  defineEmits:
    () =>
    (...args: any[]) =>
      emitted.push(args),
  router: { currentRoute: { value: { meta: {} } } },
  unref: (v: any) => v.value,
  useI18n: () => ({ t: (v: any) => v }),
  useMessage: () => ({ showMessage: () => {} }),
  useModalInner: (fn: any) => {
    openNode = fn;
    return [() => {}, { setModalProps: () => {}, closeModal: () => {} }];
  },
  queueList: async () => ({ data: [] }),
  structuredNodes: new Set(),
  ruleChainTypes: {},
  cloneDraft,
  mergeNodeConfiguration,
  validateSchema,
  completeNodeSchema,
  EntityType: { RULE_NODE: 'RULE_NODE', RULE_CHAIN: 'RULE_CHAIN' },
};
vm.runInNewContext(
  ts.transpileModule(nodeSource + '\nexports.handlers={formState,handleCancel,handleSubmit,onOpen};', {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  nodeContext,
);
const modal = nodeContext.exports.handlers;
await openNode({ descriptor: modalDescriptor, data: node, nodeId: 'cell', ruleChainId: { id: 'chain' } });
modal.formState.configuration.nested.extension = false;
modal.handleCancel();
assert.equal(node.configuration.nested.extension, true, '取消不能修改原配置');
assert.equal(emitted.length, 0, '取消已有节点不能提交变更');
await openNode({ descriptor: modalDescriptor, data: node, nodeId: 'cell', ruleChainId: { id: 'chain' } });
await modal.handleSubmit();
assert.equal(emitted.at(-1)[1].data.queueName, 'Custom');
assert.equal(emitted.at(-1)[1].data.configurationVersion, 0);
assert.equal(emitted.at(-1)[1].data.singletonMode, false, '编辑不得强制 singleton');
modal.onOpen(false);
await openNode({ descriptor: modalDescriptor, nodeId: 'new', ruleChainId: { id: 'chain' } });
modal.formState.configuration.nested.default = 9;
assert.equal(
  modalDescriptor.configurationDescriptor.nodeDefinition.defaultConfiguration.nested.default,
  1,
  '新节点不能改共享默认配置',
);
assert.equal(modal.formState.configurationVersion, 4);
modal.handleCancel();
assert.equal(emitted.at(-1)[0], 'cancel');

// Late debug/test replies must not overwrite the next node's script draft.
const scriptSource = parse(
  fs.readFileSync('src/views/tb/ruleChain/flow/components/TestScriptModal.vue', 'utf8'),
).descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '');
let openScript: any;
let resolveDebug: any;
let resolveTest: any;
const scriptContext: any = {
  ...nodeContext,
  exports: {},
  inject: () => ({ value: 'node-a' }),
  TbMsgType: { POST_TELEMETRY_REQUEST: 'POST_TELEMETRY_REQUEST' },
  isEmpty: (v: any) => !v,
  useModalInner: (fn: any) => {
    openScript = fn;
    return [() => {}, { setModalProps: () => {}, closeModal: () => {} }];
  },
  getLatestRuleNodeDebugInput: () => new Promise((resolve) => (resolveDebug = resolve)),
  testScript: () => new Promise((resolve) => (resolveTest = resolve)),
};
vm.runInNewContext(
  ts.transpileModule(scriptSource + '\nexports.handlers={loadDebug,handleTestScript,onOpen,result,messageContent};', {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  scriptContext,
);
const scriptModal = scriptContext.exports.handlers;
const scriptData = { scriptLang: 'JS', scriptContent: 'return msg;', scriptType: 'update' };
openScript(scriptData);
const pendingDebug = scriptModal.loadDebug();
scriptModal.onOpen(false);
openScript(scriptData);
resolveDebug({ data: 'old-private-data', metadata: {}, msgType: 'old' });
await pendingDebug;
assert.notEqual(scriptModal.messageContent.value, 'old-private-data');
const pendingTest = scriptModal.handleTestScript();
scriptModal.onOpen(false);
openScript(scriptData);
resolveTest({ output: 'old-test-result' });
await pendingTest;
assert.equal(scriptModal.result.value, '');

const profileSource = parse(
  fs.readFileSync('src/views/tb/deviceProfile/form.vue', 'utf8'),
).descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '');
let openProfile: any;
let resolveOldProfile: any;
let signalOldProfile: any;
const oldProfileRequested = new Promise((resolve) => (signalOldProfile = resolve));
let savedProfile: any;
const profileContext: any = {
  ...nodeContext,
  exports: {},
  nextTick: async () => {},
  isEmpty: (v: any) => !v,
  TransportType: { DEFAULT: 'DEFAULT' },
  ProvisionType: { DISABLED: 'DISABLED' },
  useUserStore: () => ({ getUserInfo: { tenantId: { id: 'tenant' } } }),
  useForm: () => [
    () => {},
    { resetFields: async () => {}, setFieldsValue: async () => {}, validate: async () => ({ name: 'edited' }) },
  ],
  useModalInner: (fn: any) => {
    openProfile = fn;
    return [() => {}, { setModalProps: () => {}, closeModal: () => {} }];
  },
  getDeviceProfileById: (id: string) =>
    id === 'old'
      ? new Promise((resolve) => {
          resolveOldProfile = resolve;
          signalOldProfile();
        })
      : Promise.resolve({
          id: { id: 'new' },
          version: 7,
          profileData: { configuration: { type: 'DEFAULT', extension: 3 } },
        }),
  saveDeviceProfile: async (value: any) => (savedProfile = value),
};
vm.runInNewContext(
  ts.transpileModule(
    profileSource + '\nexports.handlers={record,transportFrom,provisionFrom,alarmFrom,handleSubmit,onOpen};',
    {
      compilerOptions: { module: ts.ModuleKind.CommonJS },
    },
  ).outputText,
  profileContext,
);
const profileModal = profileContext.exports.handlers;
for (const field of ['transportFrom', 'provisionFrom', 'alarmFrom'])
  profileModal[field].value = {
    setFieldsValue: () => {},
    resetFields: () => {},
    validate: async () => ({ type: 'DEFAULT' }),
  };
const oldProfileOpen = openProfile({ id: { id: 'old' } });
await oldProfileRequested;
await openProfile({ id: { id: 'new' } });
resolveOldProfile({ id: { id: 'old' }, profileData: {} });
await oldProfileOpen;
assert.equal(profileModal.record.value.id.id, 'new', '迟到的设备配置不能覆盖新弹窗');
await profileModal.handleSubmit();
assert.equal(savedProfile.version, 7);
assert.equal(savedProfile.profileData.configuration.extension, 3, '保存不能覆盖设备配置扩展');
profileModal.onOpen(false);
assert.equal(profileModal.record.value.id, undefined);

const ota = otaInfoRequest(
  { id: { id: 'pkg' }, additionalInfo: { extension: 1 } },
  {
    title: 'Firmware',
    version: '1.0',
    type: 'FIRMWARE',
    deviceProfileId: { id: 'profile' },
    tag: 'tag',
    isURL: true,
    url: 'https://example.invalid/firmware',
    additionalInfo: { description: 'edited' },
    fileList: ['file'],
  },
);
assert.equal(ota.usesUrl, true);
assert.equal(ota.additionalInfo.extension, 1);
assert.equal(ota.isURL, undefined);
assert.equal(ota.fileList, undefined);

const files = [
  'ruleChain/Management.vue',
  'ruleChain/list.vue',
  'ruleChain/form.vue',
  'ruleChain/flow/index.vue',
  'ruleChain/flow/nodeForm.vue',
  'ruleChain/flow/connectTypeForm.vue',
  'ruleChain/flow/nodeTpl/EXTERNAL/aiNode.vue',
  'ruleChain/flow/nodeTpl/FLOW/ruleChain.vue',
  'ruleChain/flow/components/TestScriptModal.vue',
  'device/credentials.vue',
  'device/CredentialFields.vue',
  'device/form.vue',
  'device/detail.vue',
  'device/Connectivity.vue',
  'device/GatewayChildren.vue',
  'device/OtaAssignment.vue',
  'device/Assignment.vue',
  'device/rpcSend.vue',
  'device/PersistentRpc.vue',
  'device/list.vue',
  'deviceProfile/provisionForm.vue',
  'deviceProfile/form.vue',
  'event/index.vue',
  'otaPackage/form.vue',
  'components/SchemaFields.vue',
  'components/SecretTextArea.vue',
];
for (const name of files) {
  const file = `src/views/tb/${name}`,
    descriptor = parse(fs.readFileSync(file, 'utf8')).descriptor;
  const script = compileScript(descriptor, { id: file });
  const template = compileTemplate({
    source: descriptor.template!.content,
    id: file,
    filename: file,
    compilerOptions: { bindingMetadata: script.bindings },
  });
  assert.equal(template.errors.length, 0, `${file}: ${template.errors}`);
  const ast = ts.createSourceFile(file, script.content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  function visit(n: ts.Node) {
    if (ts.isImportDeclaration(n))
      assert.equal(n.parent.kind, ts.SyntaxKind.SourceFile, `${file}: import must stay at module scope`);
    ts.forEachChild(n, visit);
  }
  visit(ast);
}
console.log('ThingsBoard 4.3 规则链 / 设备接入契约与组件测试通过');
