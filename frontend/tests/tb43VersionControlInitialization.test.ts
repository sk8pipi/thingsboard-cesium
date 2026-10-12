import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { parse, compileScript, compileTemplate } from '@vue/compiler-sfc';
import { cloneDraft } from '../src/utils/tb/ruleGraph';
import { validateSchema } from '../src/utils/tb/schema';
import { uuidPattern } from '../src/utils/tb/versionControl';

function component(file: string, handlers: string[], bindings: any = {}) {
  const descriptor = parse(fs.readFileSync(file, 'utf8')).descriptor;
  const mounted: any[] = [],
    unmount: any[] = [],
    events: any[] = [];
  const context: any = {
    exports: {},
    ref: (value: any) => ({ value }),
    watch: () => {},
    onMounted: (fn: any) => mounted.push(fn),
    onBeforeUnmount: (fn: any) => unmount.push(fn),
    defineEmits:
      () =>
      (...args: any[]) =>
        events.push(args),
    cloneDraft,
    validateSchema,
    uuidPattern,
    vcTypes: ['DEVICE'],
    relatedSchema: () => ({}),
    relatedDefaults: () => ({}),
    validateBranch: () => {},
    setTimeout,
    clearTimeout,
    ...bindings,
  };
  const code =
    descriptor.scriptSetup!.content.replace(/^\s*import[\s\S]*?;\r?\n/gm, '') +
    '\nexports.handlers={' +
    handlers.join(',') +
    '};';
  vm.runInNewContext(
    ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } })
      .outputText,
    context,
  );
  const script = compileScript(descriptor, { id: file });
  assert.equal(
    compileTemplate({
      source: descriptor.template!.content,
      filename: file,
      id: file,
      compilerOptions: { bindingMetadata: script.bindings },
    }).errors.length,
    0,
  );
  return { handlers: context.exports.handlers, mounted, unmount, events };
}
const index = 'src/views/tb/versionControl/index.vue';
const names = [
  'configured',
  'activeTab',
  'checkingRepository',
  'error',
  'refreshRepository',
  'branch',
  'branches',
  'versions',
  'newCreate',
  'requestOpen',
  'load',
];
let provisioned = false;
const calls: string[] = [];
const page = component(index, names, {
  repositoryInfo: async () => {
    calls.push('info');
    return { configured: provisioned };
  },
  vcBranches: async () => {
    calls.push('branches');
    return [{ name: 'main', default: true }];
  },
  vcVersions: async () => {
    calls.push('versions');
    return { data: [{ id: 'version' }], totalElements: 1 };
  },
}).handlers;
await page.refreshRepository();
assert.deepEqual(calls, ['info'], '未配置仓库时不得调用会报错的分支或版本接口');
assert.equal(page.configured.value, false);
assert.equal(page.activeTab.value, 'settings');
assert.equal(page.error.value, '');
page.newCreate();
await page.load();
assert.equal(page.requestOpen.value, false);
assert.deepEqual(calls, ['info']);
provisioned = true;
await page.refreshRepository();
assert.deepEqual(calls, ['info', 'info', 'branches', 'versions']);
assert.equal(page.branch.value, 'main');
assert.equal(page.versions.value[0].id, 'version');
provisioned = false;
await page.refreshRepository();
assert.equal(page.branches.value.length, 0);
assert.equal(page.versions.value.length, 0);
assert.equal(page.checkingRepository.value, false);
const failed = component(index, names, {
  repositoryInfo: async () => {
    throw new Error('403');
  },
  vcBranches: async () => assert.fail('状态失败不得查询分支'),
}).handlers;
await failed.refreshRepository();
assert.equal(failed.configured.value, undefined, '权限/网络错误不能伪装成仓库未配置');
assert(failed.error.value.includes('仓库状态读取失败'));

let resolveInfo!: (value: any) => void;
const late = component(index, names, {
  repositoryInfo: () =>
    new Promise((resolve) => {
      resolveInfo = resolve;
    }),
  vcBranches: async () => assert.fail('卸载后不得查询分支'),
});
const pending = late.mounted[0]();
late.unmount.forEach((fn) => fn());
resolveInfo({ configured: true });
await pending;
assert.equal(late.handlers.configured.value, undefined);

let stateQueries = 0,
  writes = 0;
const setup = component('src/views/tb/versionControl/settings.vue', ['load', 'value', 'configured', 'save', 'remove'], {
  repositoryInfo: async () => ({ configured: false }),
  repositorySettings: async () => assert.fail('首次配置不得读取不存在的设置'),
  autoCommitSettingsExists: async () => false,
  autoCommitSettings: async () => assert.fail('无自动提交设置不得GET'),
  saveRepository: async () => {
    writes++;
    provisioned = true;
  },
  deleteRepository: async () => {
    writes++;
    provisioned = false;
  },
  defineEmits: () => (event: string) => {
    assert.equal(event, 'changed');
    stateQueries++;
    page.refreshRepository();
  },
}).handlers;
await setup.load();
assert.equal(setup.value.value.repositoryUri, '');
assert.equal(writes, 0, '首次打开不得自动初始化真实仓库');
setup.value.value.repositoryUri = 'https://example.invalid/test.git';
setup.value.value.password = 'fake-password';
setup.save();
await new Promise((resolve) => setImmediate(resolve));
assert.equal(writes, 1);
assert.equal(stateQueries, 1);
assert.equal(setup.value.value.password, null);
assert.equal(page.configured.value, true);
await setup.remove();
await new Promise((resolve) => setImmediate(resolve));
assert.equal(stateQueries, 2);
assert.equal(page.configured.value, false);
assert.equal(page.activeTab.value, 'settings');
console.log('实体版本控制首次进入：配置状态门禁、首次设置、保存/移除刷新、权限失败及迟到响应验证通过');
