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
