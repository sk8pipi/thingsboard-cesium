// 只读取源码和冻结的人工判定。node 此文件重算全部数字，不发业务请求。
const fs = require('fs'), path = require('path'), assert = require('assert/strict');
const root = path.resolve(__dirname, '../../..');
const ts = require(path.join(root, 'frontend/node_modules/typescript'));
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const load = p => JSON.parse(fs.readFileSync(path.join(__dirname, p), 'utf8'));
const management = ['identity-admin.json', 'entities-rules.json', 'stage3.json', 'parent.json'].flatMap(load);
const inventory = JSON.parse(read('docs/changes/vue-widget-library/full-adaptation-inventory.json'));
const catalog = JSON.parse(read('frontend/src/views/tb/dashboard/runtime/native/nativeWidgetCatalog.generated.json'));
assert.equal(catalog.length, 521);
assert.equal(inventory.entries.length, 681);
const widgets = inventory.entries.map(item => {
  const scada = item.kind === 'generated-scada';
  const status = scada || item.baseFamily ? 'partial' : 'missing';
  return { id: 'source.' + item.kind + '.' + item.sourceId, name: item.name || item.sourceId,
    module: scada ? 'SCADA原生源运行' : '原生JSON部件', section: scada ? '160个SCADA源' : '521个JSON部件',
    status, nativeEvidence: item.sourceFile + ':1',
    vueEvidence: scada ? 'frontend/src/views/tb/scadaSymbol/detail.vue:62' : 'frontend/src/views/tb/dashboard/runtime/native/nativeWidgetCatalog.ts:74',
    gap: scada ? '独立符号管理/隔离运行已实现，完整原生仪表盘宿主的别名/动作/状态/高级订阅未移植；未宣称160源全部等价'
      : item.baseFamily ? '存在' + item.baseFamily + '基础家族；目录明确不完整兼容原生造型、高级布局、脚本、动作和函数数据源'
      : '原生定义存在，但没有Vue运行家族；隐藏条目也计入全量分母',
    validation: '源码与原生资源清单对照；不是由未现场验收直接推出缺代码' };
});
const entries = [...management, ...widgets];
assert.equal(new Set(entries.map(v => v.id)).size, entries.length, '清单ID重复');
const problems = [];
for (const entry of entries) {
  assert(['full', 'partial', 'missing'].includes(entry.status));
  if (entry.status !== 'full') assert(entry.gap, entry.id + '缺少解释');
  for (const key of ['nativeEvidence', 'vueEvidence']) {
    const value = entry[key], match = value.match(/^(.+):(\d+)$/);
    if (!match || !fs.existsSync(path.join(root, match[1]))) { problems.push({ id: entry.id, key, value }); continue; }
    const count = read(match[1]).split(/\r?\n/).length;
    if (Number(match[2]) > count) problems.push({ id: entry.id, key, value, lines: count });
  }
}
if (problems.length) { console.log(JSON.stringify(problems, null, 2)); process.exit(1); }
const counts = items => ({ total: items.length, full: items.filter(v => v.status === 'full').length,
  partial: items.filter(v => v.status === 'partial').length, missing: items.filter(v => v.status === 'missing').length });
const summary = counts(entries);
summary.completePercent = Number((summary.full / summary.total * 100).toFixed(2));
const sections = Object.fromEntries([...new Set(entries.map(v => v.section))].map(name => [name, counts(entries.filter(v => v.section === name))]));
const menuSource = read('backend/ui-ngx/src/app/core/services/menu.models.ts');
const ast = ts.createSourceFile('menu.ts', menuSource, ts.ScriptTarget.Latest, true);
const declaration = ast.statements.flatMap(s => [...(s.declarationList?.declarations || [])]).find(d => d.name.text === 'menuSectionMap');
const links = declaration.initializer.arguments[0].elements.map(row => {
  const id = row.elements[0].getText(ast).split('.').pop();
  const fields = Object.fromEntries(row.elements[1].properties.filter(p => p.name?.getText(ast) !== 'id').map(p => [p.name?.getText(ast), p.initializer?.text]));
  return { id, ...fields };
}).filter(v => v.type === 'link');
const map = [
  ['/home',['首页']], ['/tenants',['租户','用户管理']], ['/tenantProfiles',['租户配置']],
  ['/resources/widgets-library',['部件资源管理','原生JSON部件','SCADA原生源运行']], ['/resources/images',['图片资源']], ['/resources/scada-symbols',['SCADA管理']],
  ['/resources/resources-library',['文件资源']], ['/resources/javascript-library',['文件资源']], ['/notification',['通知']],
  ['/settings/ai-models',['AI']], ['/mobile-center',['移动中心']], ['/settings/general',['系统设置']], ['/settings/outgoing-mail',['系统设置']],
  ['/settings/home',['首页设置']], ['/settings/notifications',['通知']], ['/settings/repository',['实体VC']], ['/settings/auto-commit',['实体VC']],
  ['/settings/queues',['队列配置']], ['/settings/trendz',['Trendz 设置']], ['/settings',['系统设置']],
  ['/security-settings/general',['系统设置']], ['/security-settings/2fa',['2FA','系统设置']], ['/security-settings/oauth2',['OAuth2 管理']],
  ['/security-settings/auditLogs',['审计']], ['/alarms/alarm-rules',['报警规则']], ['/alarms',['报警']], ['/dashboards',['仪表盘']],
  ['/entities/devices',['设备','设备接入','RPC']], ['/entities/assets',['资产']], ['/entities/entityViews',['实体视图']], ['/entities/gateways',['网关']],
  ['/profiles/deviceProfiles',['设备配置']], ['/profiles/assetProfiles',['资产配置']], ['/customers',['客户','用户管理']], ['/calculatedFields',['计算字段']],
  ['/ruleChains',['规则链']], ['/edgeManagement',['Edge']], ['/features/otaUpdates',['OTA']], ['/features/vc',['实体VC']], ['/usage',['统计']],
].sort((a,b) => b[0].length - a[0].length);
const menuCoverage = links.map(link => {
  const match = map.find(([prefix]) => link.path === prefix || link.path.startsWith(prefix + '/'));
  assert(match, '原生菜单遗漏：' + link.path);
  const coveredBy = management.filter(v => match[1].includes(v.module)).map(v => v.id);
  assert(coveredBy.length, '原生菜单无审计条目：' + link.path);
  return { id: link.id, path: link.path, coveredBy };
});
const report = { schemaVersion: 1, baselineCommit: '90101ac', scope: '本地4.3 CE Vue替代原生Angular UI；全部原生部件计入；不计PE/外部Trendz产品/Cesium扩展/保留的后端重复实现',
  method: '冻结能力项和原生源定义等权。仅full进入分子；partial与missing均不计完整。能力族可含增改查删，不逐字段加点；681源定义每源一条。不代表工时/价值/现场验收比例。',
  summary, management: counts(management), sections, nativeMenuLinks: links.length, nativeMenuPaths: new Set(links.map(v => v.path)).size, entries };
fs.writeFileSync(path.join(__dirname, 'full-inventory.json'), JSON.stringify(report, null, 2) + '\n');
fs.writeFileSync(path.join(__dirname, 'menu-coverage.json'), JSON.stringify(menuCoverage, null, 2) + '\n');
const labels = { full: '完整', partial: '部分', missing: '未移植' };
const header = '| ID | 功能 | 领域 | 判定 | 原生证据 | Vue证据 | 缺口 |\n| --- | --- | --- | --- | --- | --- | --- |\n';
const clean = s => String(s).replace(/\|/g, '/').replace(/\r?\n/g, ' ');
fs.writeFileSync(path.join(__dirname, 'management-detail.md'), '# 管理与宿主功能逐项清单\n\n按原生菜单/页面和当前源码核对；以下仅代码审计判定，现场验收未重跑。\n\n' + header + management.map(v => `| ${v.id} | ${clean(v.name)} | ${v.module} | ${labels[v.status]} | ${v.nativeEvidence} | ${v.vueEvidence} | ${clean(v.gap || '本条主要契约未发现明确缺项')} |`).join('\n') + '\n');
console.log(JSON.stringify({ summary, management: report.management, sections, menuLinks: links.length, menuPaths: report.nativeMenuPaths }, null, 2));
