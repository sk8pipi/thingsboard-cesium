# 第三阶段功能对照

更新：2026-10-12。八组管理入口与既有 API 已实现并完成本阶段本地验证。依据本仓库 Java 4.3.0-RC 与原生 UI 4.3.0；前两阶段验证不覆盖本阶段。真实外部环境未联调，不用页面数量换算 ThingsBoard 全平台迁移百分比。

| 功能组 | 范围 | 当前状态 |
| --- | --- | --- |
| SCADA | SVG/元数据/标签/行为编辑与保存、导入导出、动态表单、隔离原生渲染/动画/单位/颜色/离线图标、设备/资产属性/遥测/报警/RPC绑定 | 已实现；原生流量计及浏览器隔离验证通过 |
| 网关 | 双协议通用配置/凭证、连接器CRUD/改名/启停、六类原生默认配置、RPC参数模板、日志时间范围/过滤、状态/回报、管理RPC、子设备 | 已实现；契约与连续保存负例通过 |
| Edge | 生命周期/归属、CSV、资源分配、根链/缺失链、同步、安装/升级、属性/遥测/报警/关系/审计/事件及下行内容 | 已实现；独立持久测试通过 |
| AI 模型 | 九种提供商、模型CRUD、完整配置与扩展保留、秘密遮罩、后端聊天测试/超时 | 已实现；参数与SFC验证通过 |
| 版本控制 | 仓库/认证/分支、历史/差异、简单/复杂保存与加载、实体范围/同步策略、异步轮询/恢复/清理本地跟踪、自动提交 | 已实现；契约/生命周期验证通过 |
| 移动中心 | Android/iOS应用、64字节Base64密钥、版本/发行/商店、应用包/OAuth2关联、布局/页面、QR/配置导出/深链 | 已实现；校验与SFC验证通过 |
| 通知 | 六通道模板/请求、Slack会话、Teams webhook、移动收件者与提供商、个人原生四通道设置 | 已实现；初始化失败/迟到响应/嵌套保留验证通过 |
| 统计 | API_USAGE_STATE用量/配额/状态/趋势（含Edge），各QUEUE_STATS实例运行指标与历史 | 已实现；数据形状/参数验证通过 |

原生仪表盘完整兼容、原生部件完整移植不在本阶段范围。真实外部系统验收单独记录。

## 历史调查检查点（已由上表及最终验证取代）

- 主 Agent 唯一写入，三组只读调查完成，并审查了首批实现。未经验证，不标记完成。
- SCADA：DEC-005 已批准，架构文档已更新，源码尚未写。原生函数依赖 SVG.js 和 ctx.api；dashboard state 依赖排除范围，必须保留并明确宿主限制。
- 网关：核心协议在 gateway-management-extension.js；新版分组 shared 属性、active/inactive索引跨 scope 迁移、凭证同步均非原子，须回读和部分成功提示。旧版Base64配置不可自动改写。
- Edge 已修复资源类型切换 busy 锁死、跨实例客户草稿污染；尚需禁用保存期间客户取消/编辑、通用详情、CSV映射、下行详情。
- 通知审查需修复：三弹窗 open-change 代际与秘密清理（实际 BasicModal 事件是 open-change）、保存入口原子锁、去掉setTimeout关闭、已有非WEB默认、scratch模式清templateId、不可用已选通道可关闭、平台用户未知字段保留。
- 移动需修复：semver prerelease+build、CUSTOM path、标签校验、无协议WEB_VIEW兼容。
- 初次全量类型检查仍存在其他未修改文件错误；第二次日志 frontend/node_modules/.cache/tb43-stage3-typecheck.log 发现新增recipient computed Schema、request RadioChangeEvent、review tuple、TelemetryTrend entityType诊断，待修。未跑第三阶段行为测试或构建。
- 下一步：修首批P1/P2，实施VC、SCADA、网关，再完整回归和独立审查。

## 第三阶段固定契约后的修复分工（2026-10-11）

本轮为同一任务中小型且独立的修复包，不建立新任务或 worktree；沿用当前 API 与批准决策，禁止扩展契约、依赖或共享服务操作。

- 通知修复 Agent：只写 frontend/src/views/tb/notification/recipient/form.vue、request/form.vue、template/form.vue、request/review.vue 和 frontend/src/layouts/views/account/notifictionSetting.vue；负责初始化失败恢复、异步会话与提交锁、正文安全和六通道布局。
- 移动/VC 修复 Agent：只写 frontend/src/utils/tb/mobile.ts、frontend/src/views/tb/mobile/bundleForm.vue、frontend/src/api/tb/versionControl.ts、frontend/src/utils/tb/versionControl.ts、frontend/src/views/tb/versionControl；负责已冻结契约下的输入校验、迟到响应、空配置和任务恢复。
- Edge 修复 Agent：只写 frontend/src/views/tb/edge、frontend/src/api/tb/bulkImport.ts、frontend/src/utils/tb/bulkImport.ts、frontend/src/views/tb/components/BulkImportModal.vue；负责通用实体页签、Edge CSV 导入、下行事件详情及忙碌状态。不得修改共享 telemetry 组件；在 Edge 页以现有 API 或组件支持已有能力。
- 主 Agent：网关、SCADA、共享组件、路由、测试与文档；不写以上 Agent 所有权文件，待明确交接后集成。

各包无文件重叠，均可用 ESLint 与当前源码契约独立验证。遇到未分配文件或架构冲突立即上报，不改用户/其他 Agent 的修改。中央登记与文档只由主 Agent 维护。

移动/VC 修复包追加所有权 frontend/src/views/tb/mobile/index.vue，负责接入页面校验工具，范围无重叠。

2026-10-12 恢复：移动/VC已交还文件所有权；Edge包追加 frontend/tests/tb43EdgeManagement.test.ts 用于持久行为验证，主 Agent 不写该文件。

2026-10-12 集成：三修复包已交还所有权与验证摘要；主 Agent 统一集成。安排只读交叉审查：通知 Agent 审 SCADA 沙箱与动作桥；移动/VC Agent 审网关协议与生命周期；Edge Agent 审 AI/统计/移动/VC/通知的最终契约与权限。审查阶段禁止写入。网关和 SCADA 主要代码已写入，第三阶段综合测试/浏览器/构建验证进行中；不以页面存在宣称全部完成。

最终修复检查点：网关协议识别、CLIENT回报/SHARED下发分离、legacy连接器CRUD启停改名、RPC参数模板、Version和configVersion、跨网关草稿清理、秘密递归遮罩及保留名冲突已修；SCADA嵌套密码过滤、动态属性/条件、未知XML与链接内图形保留、空RPC、opaque-origin随机ID、初始化握手及超时已修；本平台JS_MODULE在iframe内加载，外部模块URL禁止。MDI/原生SVG图标通过本地静态数据受控桥，不加载外网。Mobile密钥改64bytes/Base64，通知WEB按钮与嵌套字段深合并，用量补Edge；增加未应用JSON草稿门禁。下一步最终ESLint、四项持久回归、含实际浏览器的阶段3测试、类型/构建及交叉复核。

## 最终集成记录（2026-10-12）

交叉复核发现的旧协议连续保存撤销前次变更、重复/空连接器文件名、启停丢 descriptor/wrapper 扩展、字符串CLIENT回报匹配、SCADA动态ColorProcessor/条件极性/数组项条件、移动Base64空白与WEB nullable/部分嵌套配置均已修复并加入持久负例。旧网关草稿优先最新SHARED下发，CLIENT仅显示实际回报；停用草稿中保留`__vueLegacyDescriptor`/`__vueLegacyWrapper`，原生依旧读取connector/config，重新启用恢复扩展。

八组当前入口和已执行验证以上表及 verification.md 为准；前述“待实现/下一步”仅是历史调查记录。排除的完整仪表盘/部件仍未迁移。SCADA高级颜色常量边界支持，dashboard state/导航和实体别名/latestKey实时颜色订阅保留为完整仪表盘宿主限制；其他外部模块URL明确拒绝。没有改变后端或真实数据，不新增依赖。现场网关/Edge/AI/仓库/移动端/通知提供商与权限验收尚未执行。

2026-10-12 用户首次打开VC反馈补修：原首页在仓库未配置时直接查分支，触发后端No settings错误。现以既有repositoryInfo检查作为入口门禁，未配置打开设置页；保存/移除后刷新分支与历史，权限/网络失败不误判为未配置。新增独立首次进入回归测试；不自动写真实仓库设置。
