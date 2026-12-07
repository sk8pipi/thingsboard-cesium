# 验证记录

在 frontend 目录使用本地依赖执行。

| 检查 | 结果 |
| --- | --- |
| node tests/mapUndergroundWebgl.cjs | 真实 Chrome WebGL2 通过。页面设置使用浏览器 File API 选择配置，仅应用勾选分组，移动按钮后导出当前草稿。CesiumMap 使用本地椭球地形和测试瓦片，验证空资产、模型加载失败、局部透明、井筒、禁止地下选点，以及飞行中进入、迟到资源和返回时的相机及设备位置。 |
| pnpm exec esno tests/mapScenePageConfig.test.ts | 通过。覆盖分组导入、追加和替换、格式与版本检查、导出再导入、隐式旧模型、布局兼容、绑定锁定及 Vue 组件编译。 |
| pnpm exec esno tests/mapModelAnchorEditor.test.ts | 通过。实际编辑器函数在模拟 Dashboard / 设备 API 下确认：服务端已绑定模型发生变更时显示模型与点位数、阻止所有写入；纯展示变更仅写模板。另覆盖地下禁止选点、模板失败、设备同步部分失败与重试。 |
| mapModelAnchor、mapUnifiedPick、mapUnifiedPoint、mapGlobalDeviceLocation、mapAssetPointFilter、mapAssetHierarchy、mapScreenResponsive | 各自使用 pnpm exec esno 运行对应 tests/*.test.ts，均通过。 |
| ESLint、git diff --check | 修改涉及的前端代码和测试通过定向 ESLint。工作区 diff 空白检查通过。 |
| pnpm run type:check | 全仓检查仍有错误，例如 Authority.vue 缺少 roleEnum、ColorPicker 属性类型不匹配。vue-tsc 输出中本次修改的文件未报错。 |
| scripts/validate-agent-governance.ps1 | 报一项：本任务与待提交审计使用同一工作树。用户已单独允许本次共用，校验脚本保留原规则。 |

真实 ThingsBoard 租户登录、远程 ion 授权与线上瓦片效果需要在实际账号环境联调。测试没有更改真实大屏、设备或坐标。
## 2026-12-06 原油田 Demo 场景续作

- 在 frontend 运行 node scripts/export-oilfield-tiles.cjs 成功。地上瓦片包含 12 个部件和 15,540 个三角形，地下瓦片包含 16 个部件和 16,100 个三角形。两组重建后的 GLB 与 tileset 文件 SHA-256 保持一致。
- 通过隔离 Vite 开发服务实测前端部署路径 /vue/。油田配置以及地上、地下 GLB 静态文件均返回 HTTP 200。
- node tests/mapUndergroundWebgl.cjs 通过。实际导入随项目交付的油田配置和两组完整 GLB 内容，验证应用根路径相对 URL、地图预设、初始镜头、地下切换及恢复。在真实地上井口装置表面完成拾取，得到对应模型锚点。地下时仍按只读交互处理。
- 浏览器自动测试在本地替代底图和地形下执行，未请求 OSM 公共瓦片。在线瓦片及真实登录账号下的保存与分配未联调。
- 场景配置、编辑器、模型锚点、统一拾取、全局设备坐标、资产过滤六组测试通过。修改涉及的 Vue、TS 和浏览器测试文件通过定向 ESLint，git diff --check 通过。治理检查只报告用户已批准的共用工作树例外。
- 全仓类型检查仍有既有错误。本次修改文件的诊断数量为 0。

## 2026-12-06 油田资源部署路径修复

当前 Vite 返回的 BASE_URL 为 /vue。旧代码用 URL 解析相对资源时落到站点根路径，原地址返回 404。修复将部署根路径统一视作目录。现场确认本地 Vite 的/vue/oilfield-demo 下两组 tileset.json 均响应 200，相应 GLB 同样可读。配置文件原有相对引用可继续使用。

使用 BASE_URL 为 /vue 的真实 Chrome WebGL2 回归测试已通过，覆盖配置下载、两套模型载入和设备表面拾取。

## 2026-12-06 地下补光与点位编辑

- Chrome WebGL2 读取实际油田 GLB。地下透明度可在 5%、10%、18% 切换，补光只作用于地下模型，当前镜头保持稳定。8 个半透明水泥环在确认期隐藏，选点结束恢复。真实套管点击返回地下锚点、约 -2073 米椭球高度和井口相对垂深。
- 浏览器覆盖地下设备点位显隐和返回地表后的相机恢复。编辑器函数通过模拟模板与位置 API 验证地下确认、取消、负高保存、展示层持久化和单纯亮度调整不触发设备写入。统一拾取回归覆盖地下空白和地表模型不可选，避免回退地形。
- 工作区前端文件定向 ESLint 通过。原模型几何和瓦片地址保留，离线导出可复现。全仓 vue-tsc 仍有其他模块的已有报错，本轮修改的文件无相关诊断。
- 验证使用本地瓦片和模拟接口。真实租户的设备位置写入未联调。治理脚本仍报告此前用户批准的两项任务共用工作树例外。

## 2026-12-07 油田地下模型修复

- 重新导出后核对地上 GLB 与 tileset JSON 的 SHA-256，均与本轮前一致。地下八组水泥环和套管最低高程一致到 1 米以内，九个设备外壳均位于地表以下。
- `node tests/mapUndergroundWebgl.cjs` 与 `pnpm exec esno tests/mapUnifiedPick.test.ts` 通过。前者加载实际 GLB，在真实 WebGL 中确认井轨迹、储层和设备显隐，从修复后的深部套管及电潜泵外壳分别拾取得到地下锚点，切回地表恢复镜头。
- 已在本机实际租户的「油田」大屏查看模式刷新和切换地下，目视确认完整的两条井轨迹、橙色储层块及彩色设备外壳。本轮验证未保存大屏或设备位置。若此前有点位选在错位的地下网格上，可通过原有流程重新选点。

## 2026-12-07 地下资产筛选空状态

- `node tests/mapUndergroundWebgl.cjs` 通过。已绑定模型和示意井仅在匹配资产下显示。使用真实油田瓦片验证选择资产后隐藏未绑定模型和井轨迹，并提示从「全部资产」查看。清除筛选后恢复地下内容，提示消失。
- `esno tests/mapAssetPointFilter.test.ts` 通过，覆盖资产后代和设备点位筛选。本轮浏览器验证使用本地测试场景和瓦片。

## 2026-12-07 用户页地上与地下设备同屏

- `node tests/mapUndergroundWebgl.cjs` 通过。用现有油田瓦片验证用户地下视角两层点位同屏、资产切换、未绑定模型隐藏时地下设备独立显示及局部透视、宽视口内两层点位同时入画、遥测更新保持镜头、地上资产的空状态和返回地表后的镜头恢复。
- 实际 `MapHome.vue` 在模拟仪表盘和资产关系下验证了顶部视角切换及按资产更新设备列表。`mapAssetPointFilter`、`mapUnifiedPick`、`mapModelAnchorEditor` 和本轮定向 ESLint 通过。
- 浏览器使用本地瓦片和测试点位，未在真实租户验证设备资产关系和位置配置。

## 2026-12-07 资产选择保留完整模型

- `node tests/mapUndergroundWebgl.cjs` 通过。用已绑定其他资产的测试模型和未绑定资产的油田瓦片验证，用户切换设备资产时保留地表和地下模型、示意井、井轨迹、局部透视和当前镜头，同时移除资产范围以外的设备点位。
- 实际 `MapHome.vue` 在模拟关系下通过资产切换验证，设备资产选择只用于点位和无模型场景的取景。`mapAssetHierarchy` 和定向 ESLint 通过，类型检查仍有其他文件的既有报错。

## 2026-12-07 按资产切换仪表盘

- Chrome WebGL2 通过。现有浏览器夹具加载真实 `MapWidgetLayer` 与 GridStack，验证默认、注水、采油、未配置资产及快速切换。部件数据传输使用测试替身，验证旧订阅释放以及按资产限定聚合数据范围。
- `mapScenePageConfig`、`mapModelAnchorEditor`、`mapAssetPointFilter`、`mapAssetHierarchy`、`mapWidgetFullscreen` 与定向 ESLint 通过。验证旧模板兼容、草稿布局独立、删除专属布局、油田设备与 Key 绑定、仅模板保存，以及「总览」保留地下状态和资产。
- 真实租户的油田模板未保存或变更。校验脚本仍只报告此前获准的任务共用工作树。
- 全仓 `vue-tsc` 仍报告其他模块的既有错误，本次涉及的运行代码无类型诊断。
