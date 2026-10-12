import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import ts from 'typescript';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { parseImportCsv, validateImport, redactImportError } from '../src/utils/tb/bulkImport';
import { authScope, takeOAuthQuery } from '../src/utils/tb/authFlow';
import { safeAjaxError } from '../src/utils/tb/sensitiveLog';
import { validateTransport, lwm2mDefault } from '../src/utils/tb/transportSchemas';
import {
  calculatedSchema,
  newCalculatedConfiguration,
  normalizeCalculated,
  validateCalculated,
} from '../src/utils/tb/calculatedFieldSchemas';
import { defaultFor, validateSchema } from '../src/utils/tb/schema';
import { scriptTestArguments } from '../src/utils/tb/scriptTest';
import { createOAuth2Proxy, oauth2ForwardedHeaders } from '../build/options/oauth2Proxy';
import { changeOutputType } from '../src/utils/tb/calculatedFieldSchemas';

// Exercise proxy hooks without starting services; inbound forwarded headers must not control redirects.
const proxy = createOAuth2Proxy();
assert.deepEqual(Object.keys(proxy), ['/api/noauth/oauth2Clients', '/oauth2/authorization/', '/login/oauth2/code/']);
assert.equal(proxy['/oauth2/authorization/'].changeOrigin, false);
const incoming = {
  headers: { host: 'iot.local:5173', 'x-forwarded-proto': 'https', 'x-forwarded-port': '443' },
  socket: {},
};
assert.deepEqual(oauth2ForwardedHeaders(incoming as any), {
  'x-forwarded-host': 'iot.local:5173',
  'x-forwarded-proto': 'http',
  'x-forwarded-port': '5173',
});
assert.equal(
  oauth2ForwardedHeaders({ headers: { host: 'iot.local' }, socket: { encrypted: true } } as any)['x-forwarded-port'],
  '443',
);
let proxyHook: any;
proxy['/login/oauth2/code/'].configure!(
  {
    on: (event: string, handler: any) => {
      assert.equal(event, 'proxyReq');
      proxyHook = handler;
    },
  } as any,
  proxy['/login/oauth2/code/'],
);
const forwarded: any = {};
proxyHook(
  {
    setHeader: (key: string, value: string) => {
      forwarded[key] = value;
    },
  },
  incoming,
);
assert.deepEqual(forwarded, oauth2ForwardedHeaders(incoming as any));
assert.throws(() => createOAuth2Proxy('/login'), /两级/);
assert.equal(createOAuth2Proxy('/custom/oauth/callback/')['/custom/oauth/callback/'].target, 'http://localhost:8080');
const viteConfig = fs.readFileSync('vite.config.ts', 'utf8');
assert(viteConfig.indexOf('...createOAuth2Proxy(') < viteConfig.indexOf("'/api':"));
assert(viteConfig.includes("'/api/ws':") && viteConfig.includes("'/video-stream':"));

const output = newCalculatedConfiguration('SIMPLE').output;
output.strategy.saveLatest = false;
output.extension = 'keep';
changeOutputType(output, 'ATTRIBUTES', 'TIME_SERIES');
assert.equal(output.strategy.saveAttribute, true);
assert.equal(output.strategy.saveLatest, undefined);
output.strategy.saveAttribute = false;
changeOutputType(output, 'TIME_SERIES', 'ATTRIBUTES');
assert.equal(output.strategy.saveLatest, false);
changeOutputType(output, 'ATTRIBUTES', 'TIME_SERIES');
assert.equal(output.strategy.saveAttribute, false);
assert.equal(output.extension, 'keep');
assert.deepEqual(defaultFor(calculatedSchema('SIMPLE').output.fields!.strategy), { type: 'RULE_CHAIN' });

const csv = '\uFEFFname,type,note,access_token\r\n"device,01",default,"line 1\nline 2 ""quoted""",secret\r\n';
assert.deepEqual(parseImportCsv(csv, ','), [
  ['name', 'type', 'note', 'access_token'],
  ['device,01', 'default', 'line 1\nline 2 "quoted"', 'secret'],
]);
assert.deepEqual(parseImportCsv('01;false;0\n02;true;1', ';')[0], ['01', 'false', '0']);
for (const invalid of ['a,b\nc', '"unterminated', '"closed"bad,b', 'a"b,c'])
  assert.throws(() => parseImportCsv(invalid, ','));
const columns = [
  { type: 'NAME' },
  { type: 'TYPE' },
  { type: 'SERVER_ATTRIBUTE', key: 'note' },
  { type: 'ACCESS_TOKEN' },
];
const rows = parseImportCsv(csv, ',').slice(1);
assert.doesNotThrow(() => validateImport(columns, rows, 'device'));
assert.throws(() => validateImport(columns, rows, 'asset'), /不支持/);
assert.throws(() => validateImport([{ type: 'NAME' }, { type: 'NAME' }], [['a', 'b']], 'device'), /各映射一次/);
assert.throws(
  () => validateImport([{ type: 'NAME' }, { type: 'TYPE' }, { type: 'SERVER_ATTRIBUTE' }], [['a', 'b', 'c']], 'device'),
  /键名/,
);
assert.equal(redactImportError('Invalid secret for device', rows, columns), 'Invalid [已隐藏凭证] for device');

const token = (scope: string, exp = Date.now() / 1000 + 600) =>
  `header.${Buffer.from(JSON.stringify({ scopes: [scope], exp })).toString('base64url')}.signature`;
const session = { token: token('TENANT_ADMIN'), refreshToken: token('REFRESH_TOKEN') };
assert.equal(authScope(session), 'SESSION');
assert.equal(
  authScope({ token: token('PRE_VERIFICATION_TOKEN'), scope: 'PRE_VERIFICATION_TOKEN' }),
  'PRE_VERIFICATION_TOKEN',
);
assert.equal(authScope({ token: token('MFA_CONFIGURATION_TOKEN') }), 'MFA_CONFIGURATION_TOKEN');
assert.throws(() => authScope({ token: token('TENANT_ADMIN') }), /不完整/);
assert.throws(() => authScope({ token: token('PRE_VERIFICATION_TOKEN'), scope: 'MFA_CONFIGURATION_TOKEN' }), /不一致/);
assert.throws(() => authScope({ token: token('TENANT_ADMIN', 1), refreshToken: 'x' }), /过期/);
const query = takeOAuthQuery(
  'https://iot.example/auth/login?accessToken=sensitive&refreshToken=refresh&redirect=%2Fmap-home#hash',
);
assert.equal(query.cleanUrl, '/auth/login?redirect=%2Fmap-home#hash');
assert.deepEqual(query.pair, { token: 'sensitive', refreshToken: 'refresh' });
assert.equal(takeOAuthQuery('https://iot.example/?accessToken=a').incomplete, true);
const diagnostic = JSON.stringify(
  safeAjaxError({
    message: 'sensitive',
    config: {
      url: '/api/auth/check?verificationCode=123456',
      data: { password: 'sensitive' },
      headers: { 'X-Authorization': 'sensitive' },
    },
    response: { status: 400, data: { message: 'sensitive' } },
  }),
);
assert(!diagnostic.includes('sensitive') && !diagnostic.includes('123456'));

const snmp = {
  type: 'SNMP',
  timeoutMs: 500,
  retries: 0,
  communicationConfigs: [
    {
      spec: 'TELEMETRY_QUERYING',
      queryingFrequencyMs: 1,
      mappings: [{ oid: '1.3.6.1', key: 'temperature', dataType: 'DOUBLE' }],
    },
  ],
};
assert.deepEqual(validateTransport(snmp), []);
assert(
  validateTransport({ ...snmp, communicationConfigs: [{ ...snmp.communicationConfigs[0], queryingFrequencyMs: 0 }] })
    .length,
);
assert(
  validateTransport({
    ...snmp,
    communicationConfigs: [...snmp.communicationConfigs, ...snmp.communicationConfigs],
  }).some((e) => e.includes('重复')),
);
assert(validateTransport({ type: 'TCP' }).length);
assert.deepEqual(validateTransport(lwm2mDefault()), []);
const lwm = lwm2mDefault();
lwm.observeAttr.keyName['/3_1.0/0/1'] = 'name';
assert.deepEqual(validateTransport(lwm), []);
assert.deepEqual(
  validateSchema(
    { enabled: false, value: 0 },
    {
      enabled: { label: 'enabled', required: true, kind: 'boolean' },
      value: { label: 'value', required: true, kind: 'number' },
    },
  ),
  [],
);
assert.deepEqual(defaultFor({ label: 'row', kind: 'object', default: { a: 1, extra: { x: true } } }), {
  a: 1,
  extra: { x: true },
});

const args = {
  temperature: { refEntityKey: { key: 'temperature', type: 'TS_LATEST' }, defaultValue: '0', extra: 'keep' },
};
for (const type of ['PROPAGATION', 'RELATED_ENTITIES_AGGREGATION', 'ENTITY_AGGREGATION']) {
  const c = newCalculatedConfiguration(type);
  c.arguments = args;
  if (type.includes('AGGREGATION'))
    c.metrics = { average: { function: 'AVG', input: { type: 'key', key: 'temperature' }, defaultValue: 0 } };
  assert.deepEqual(validateCalculated(type, c), [], type);
  const record = { ...c, extension: { a: 1 } };
  const normalized = normalizeCalculated(record);
  assert.deepEqual(normalized.extension, { a: 1 });
  assert.equal(normalized.arguments.temperature.extra, 'keep');
  assert.deepEqual(record, { ...c, extension: { a: 1 } });
}
const cf = newCalculatedConfiguration('SCRIPT');
cf.arguments = { my_arg1: { refEntityKey: { type: 'TS_ROLLING', key: 'x' }, limit: 100, timeWindow: 900000 } };
cf.expression = 'return my_arg1;';
assert.deepEqual(validateCalculated('SCRIPT', cf), []);
assert(
  validateCalculated('ENTITY_AGGREGATION', {
    ...newCalculatedConfiguration('ENTITY_AGGREGATION'),
    arguments: cf.arguments,
  }).length,
);
const geofence = newCalculatedConfiguration('GEOFENCING');
geofence.zoneGroups = {
  zones: {
    perimeterKeyName: 'perimeter',
    reportStrategy: 'REPORT_PRESENCE_STATUS_ONLY',
    createRelationsWithMatchedZones: false,
  },
};
assert.deepEqual(validateCalculated('GEOFENCING', geofence), []);
const rule = defaultFor(calculatedSchema('ALARM').createRules.item!);
rule.condition.expression.filters = [
  {
    argument: 'temperature',
    valueType: 'NUMERIC',
    operation: 'AND',
    predicates: [{ type: 'NUMERIC', operation: 'GREATER_OR_EQUAL', value: { staticValue: 0 } }],
  },
];
const alarm = {
  ...newCalculatedConfiguration('ALARM'),
  arguments: args,
  createRules: { MAJOR: rule },
  extension: 'keep',
};
assert.deepEqual(validateCalculated('ALARM', alarm), []);
const badAlarm = JSON.parse(JSON.stringify(alarm));
badAlarm.createRules.MAJOR.condition.expression.filters[0].predicates[0].value.dynamicValueArgument = 'temperature';
assert(validateCalculated('ALARM', badAlarm).some((e) => e.includes('二选一')));
const noData = JSON.parse(JSON.stringify(alarm));
noData.createRules.MAJOR.condition.type = 'DURATION';
noData.createRules.MAJOR.condition.value = { staticValue: 1 };
noData.createRules.MAJOR.condition.unit = 'SECONDS';
noData.createRules.MAJOR.condition.expression.filters[0].predicates = [
  { type: 'NO_DATA', unit: 'SECONDS', duration: { staticValue: 60 } },
];
assert(validateCalculated('ALARM', noData).some((e) => e.includes('无数据')));
assert.equal(normalizeCalculated(alarm).extension, 'keep');
assert.deepEqual(
  scriptTestArguments(
    { n: { type: 'SINGLE_VALUE', value: 0 }, b: { value: false }, obj: { valueType: 'JSON', value: '{"a":1}' } },
    123,
  ),
  {
    n: { type: 'SINGLE_VALUE', ts: 123, value: 0 },
    b: { type: 'SINGLE_VALUE', ts: 123, value: false },
    obj: { type: 'SINGLE_VALUE', ts: 123, value: { a: 1 } },
  },
);
assert.equal(
  scriptTestArguments({ n: { type: 'TS_ROLLING', startTs: 0, endTs: 10, values: [{ ts: 2, value: 0 }] } }).n.type,
  'TS_ROLLING',
);
assert.throws(
  () => scriptTestArguments({ n: { type: 'TS_ROLLING', startTs: 0, endTs: 1, values: [{ ts: 2, value: 0 }] } }),
  /时间窗/,
);

function loadModule(file: string, globals: any) {
  const source = fs.readFileSync(path.resolve(file), 'utf8').replace(/^import[\s\S]*?;\r?\n/gm, '');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const context = { exports: {}, ...globals };
  vm.runInNewContext(output, context);
  return context.exports as any;
}
// Run actual structured form handlers; recursive templates are compiled below.
const fieldSource = parse(
  fs.readFileSync('src/views/tb/components/SchemaFields.vue', 'utf8'),
).descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '');
const fieldValue: any = { names: { existing: { unknown: 'keep' } }, entry: false };
const emitted: any[] = [];
const fieldContext: any = {
  exports: {},
  defineOptions: () => {},
  defineProps: () => ({ value: fieldValue, schema: {} }),
  defineEmits:
    () =>
    (...args: any[]) =>
      emitted.push(args),
  defaultFor,
  message: { warning: () => {} },
};
vm.runInNewContext(
  ts.transpileModule(`${fieldSource}\nexports.handlers = { set, addMap, rename, toTime, fromTime };`, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  fieldContext,
);
const handlers = fieldContext.exports.handlers;
handlers.addMap('names', { kind: 'map', item: { kind: 'object', default: { key: '' } } });
assert.equal(fieldValue.names.item1.key, '');
handlers.rename('names', 'existing', 'renamed');
assert.equal(fieldValue.names.renamed.unknown, 'keep');
handlers.rename('names', 'renamed', 'item1');
handlers.rename('names', 'renamed', '__proto__');
assert.equal(fieldValue.names.renamed.unknown, 'keep');
handlers.set('entry', 0);
assert.equal(emitted.at(-1)[1], 0);
assert.equal(handlers.fromTime('23:59:59'), 86399000);
assert.equal(handlers.toTime(86399000), '23:59:59');
function transportComponent(file: string) {
  const source = parse(fs.readFileSync(file, 'utf8')).descriptor.scriptSetup!.content.replace(
    /^\s*import[\s\S]*?;\r?\n/gm,
    '',
  );
  let exposed: any;
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
    ref: (value: any) => ({ value }),
    reactive: (value: any) => value,
    cloneDeep: (value: any) => JSON.parse(JSON.stringify(value)),
    useI18n: () => ({ t: (value: any) => value }),
    defineEmits: () => () => {},
    defineExpose: (value: any) => {
      exposed = value;
    },
  });
  return exposed;
}
const mqttForm = transportComponent('src/views/tb/deviceProfile/transport/mqtt.vue');
await mqttForm.setFieldsValue({ type: 'MQTT', sparkplug: true, extension: { keep: 1 } });
assert.equal((await mqttForm.validate()).extension.keep, 1);
await mqttForm.setFieldsValue({ type: 'MQTT' });
assert.equal(mqttForm.getDraftValue().sparkplug, false);
assert.equal(mqttForm.getDraftValue().extension, undefined);
const coapForm = transportComponent('src/views/tb/deviceProfile/transport/coap.vue');
assert.equal((await coapForm.validate()).clientSettings.psmActivityTimer, 10000);
const originalCoap = {
  type: 'COAP',
  clientSettings: {
    powerMode: 'PSM',
    psmActivityTimer: 5000,
    edrxCycle: 81000,
    pagingTransmissionWindow: 10000,
    extension: 'keep',
  },
};
await coapForm.setFieldsValue(originalCoap);
assert.equal((await coapForm.validate()).clientSettings.psmActivityTimer, 5000);
assert.equal((await coapForm.validate()).clientSettings.psmActivityTimer, 5000, '重复校验不能累乘单位');
assert.equal(coapForm.getDraftValue().clientSettings.extension, 'keep');
assert.equal(originalCoap.clientSettings.psmActivityTimer, 5000, '草稿转换不能修改原配置');
// Execute actual API functions without network: JSON arrays and explicit pre-token headers.
const calls: any[] = [];
const http = Object.fromEntries(
  ['get', 'post', 'postJson', 'put', 'delete'].map((method) => [
    method,
    (config: any, options: any) => {
      calls.push({ method, config, options });
      return Promise.resolve({});
    },
  ]),
);
const api = loadModule('src/api/tb/twoFactorAuth.ts', { defHttp: http });
await api.checkTwoFaCode('TOTP', '001234', 'pre-secret');
assert.equal(calls.at(-1).config.url, '/api/auth/2fa/verification/check?providerType=TOTP&verificationCode=001234');
assert.equal(calls.at(-1).config.headers['X-Authorization'], 'Bearer pre-secret');
assert.equal(calls.at(-1).options.withToken, false);
const oauth = loadModule('src/api/tb/oauth2.ts', { defHttp: http });
await oauth.updateDomainClients('domain', []);
assert.deepEqual(Array.from(calls.at(-1).config.data), []);
assert.equal(calls.at(-1).method, 'put');
const key = loadModule('src/api/tb/apiKey.ts', { defHttp: http });
await key.updateApiKeyDescription('id', 'a "quoted" description');
assert.equal(calls.at(-1).config.data, 'a "quoted" description');
assert.equal(calls.at(-1).config.headers['Content-Type'], 'text/plain');

// Execute userStore actions: MFA must not load user info or write any pre-token to caches/native session.
const caches = new Map();
const storage = new Map();
let pair: any = { token: token('PRE_VERIFICATION_TOKEN'), scope: 'PRE_VERIFICATION_TOKEN' };
let userLoads = 0;
const storeModule = loadModule('src/store/modules/user.ts', {
  defineStore: (_id: string, config: any) => config,
  store: {},
  useLocale: () => ({ changeLocale: () => {}, getLocale: { value: 'zh_CN' } }),
  authScope,
  loginApi: async () => pair,
  userInfoApi: async () => {
    userLoads++;
    return { authority: 'TENANT_ADMIN' };
  },
  setAuthCache: (k: any, v: any) => caches.set(k, v),
  getAuthCache: (k: any) => caches.get(k),
  TOKEN_KEY: 'token',
  REFRESH_TOKEN_KEY: 'refresh',
  USER_INFO_KEY: 'user',
  AUTHORITY_KEY: 'authority',
  SESSION_TIMEOUT_KEY: 'timeout',
  localStorage: { setItem: (k: any, v: any) => storage.set(k, v), removeItem: (k: any) => storage.delete(k) },
  getExpiration: (v: string) => new Date(Date.now() + 60000),
  mitt: () => ({}),
});
const definition = storeModule.useUserStore;
const state: any = { ...definition.state() };
Object.assign(state, definition.actions);
Object.entries(definition.getters).forEach(([key, getter]: [string, any]) =>
  Object.defineProperty(state, key, { get: () => getter.call(state) }),
);
state.afterLoginAction = async () => {};
await state.login({ username: 'u', password: 'p' });
assert.equal(userLoads, 0);
assert.equal(state.pendingMfa.scope, 'PRE_VERIFICATION_TOKEN');
assert(!JSON.stringify([...caches]).includes(pair.token));
assert(!storage.size);
assert.throws(() => state.setToken(pair), /二次验证/);
pair = session;
await state.completeLogin(pair);
assert.equal(userLoads, 1);
assert.equal(state.pendingMfa, undefined);
assert.equal(storage.get('jwt_token'), session.token);
state.setToken(undefined);
assert.equal(storage.size, 0);
const staleSession = state.completeLogin(session);
state.authEpoch++;
state.setToken(undefined);
await staleSession;
assert.equal(storage.size, 0, '迟到认证响应不能恢复已退出会话');
const extensionCf = { ...alarm, extension: { type: 'key', function: 'keep', argument: 'not-a-real-argument' } };
assert.deepEqual(normalizeCalculated(extensionCf).extension, extensionCf.extension);
assert.deepEqual(validateCalculated('ALARM', extensionCf), []);

// Compile all added templates, including recursive structured inputs and direct component imports.
const components = [
  'views/tb/device/list.vue',
  'views/tb/asset/list.vue',
  'views/tb/components/SchemaFields.vue',
  'views/tb/components/BulkImportModal.vue',
  'layouts/views/account/ApiKeyManagement.vue',
  'layouts/views/account/TwoFactorAccount.vue',
  'layouts/views/login/TwoFactorChallenge.vue',
  'layouts/views/login/Login.vue',
  'views/tb/setting/TwoFactorSetting.vue',
  'views/tb/setting/OAuth2Management.vue',
  'views/tb/deviceProfile/transport/ProtocolFields.vue',
  'views/tb/deviceProfile/transport/transportForm.vue',
  'views/tb/deviceProfile/transport/mqtt.vue',
  'views/tb/deviceProfile/transport/coap.vue',
  'views/tb/calculatedField/CompleteFieldForm.vue',
  'views/tb/calculatedField/ScriptTest.vue',
  'views/tb/calculatedField/AlarmRules.vue',
];
for (const file of components) {
  const filename = path.resolve('src', file);
  const { descriptor, errors } = parse(fs.readFileSync(filename, 'utf8'), { filename });
  assert.deepEqual(errors, [], file);
  const script = compileScript(descriptor, { id: file });
  const scriptAst = ts.createSourceFile(file + '.ts', script.content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const checkImports = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) assert(ts.isSourceFile(node.parent), `${file}: import 必须位于生成模块的顶层`);
    ts.forEachChild(node, checkImports);
  };
  checkImports(scriptAst);
  const result = compileTemplate({
    source: descriptor.template!.content,
    filename,
    id: file,
    compilerOptions: { bindingMetadata: script.bindings },
    isProd: true,
  });
  assert.deepEqual(result.errors, [], file);
}
console.log('ThingsBoard 4.3 日常管理：CSV、认证/日志、协议、计算字段、真实 API/Store 与 SFC 编译验证通过');
