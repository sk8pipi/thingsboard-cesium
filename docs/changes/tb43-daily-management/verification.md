# 验证记录

## 基线

2026-10-09：Windows PowerShell，HEAD 582f9e7，开始工作树干净。后端源码 4.3.0-RC、原生 UI 4.3.0、Vue package 4.2.0。未读取秘密文件，未操作共享服务或真实业务数据。

## 第一阶段已执行

- `pnpm exec esno tests/tb43DailyManagement.test.ts`：通过。验证 CSV 引号/BOM/列映射/凭证脱敏、认证范围与 URL 清理、HTTP 日志脱敏、SNMP/LwM2M 配置、普通计算字段与报警递归配置、扩展保留和脚本测试参数。
- 同一测试直接执行 API 封装和 User Store，确认验证码前导零、预认证显式请求头且不走普通 Token、解除全部域名客户端保留空数组、API Key 描述保持原始字符串、预认证不写缓存及迟到响应不恢复退出会话。
- 同一测试直接执行结构化表单和 MQTT/CoAP 组件处理函数，确认键名修改/重复与危险键拦截、毫秒时间转换、MQTT 重置及扩展清理、CoAP 重复校验不累乘且不修改原配置；编译 17 个组件的 script/template，并检查生成模块的 import 位于顶层。
- OAuth2 代理测试：无需启动服务，执行真实代理 hook，验证默认/自定义回调前缀、专用代理优先级、保留 Host、按实际连接覆盖转发协议/端口、不信任入站同名头，以及原 API/WebSocket/视频代理入口保留。
- ESLint：本轮 51 个 TypeScript/Vue 文件通过；被默认忽略的 `build/options/oauth2Proxy.ts` 已单独使用 `--no-ignore` 检查通过。最后调整的组件与登录守卫再次单独通过。
- 全量 `pnpm run type:check`：最终退出 2，报告 154 项错误；与实际修改/新增文件列表交叉核对后，本轮文件诊断数为 0。剩余错误位于未修改的 Authority/地图 SDK/部件及其测试等文件；没有独立运行 HEAD 的全量基线，不能宣称全量类型检查通过。
- 生产构建：最终 `pnpm run build` 退出 0，7401 模块转换，耗时 2m25s。使用当前进程环境指定不压缩、8GB Node 上限，输出到被忽略的 `node_modules/.cache/tb43-build`。缺失 `.env.production` 提示存在，但构建使用当前环境继续；没有读取或创建密钥文件。
- `git diff --check`：通过；仅报告 Git 的换行转换提示。
- `powershell -ExecutionPolicy Bypass -File scripts/validate-agent-governance.ps1`：最终通过，1 个活动任务、4 个 Agent 执行配置，状态为待人工提交。

构建、类型和 ESLint 完整输出只放在被忽略的 `frontend/node_modules/.cache/tb43-*.log`，本记录不复制完整日志。

## 未验证

- 尚未执行浏览器交互端到端测试、真实身份源回调、2FA 邮件/短信、物理协议设备、真实批量导入和计算字段事件链；未启动/停止共享服务或自动启用认证。
- 本轮复用既有后端，未改 Java/schema，未运行 Java 全仓库测试。

## 环境验收清单

1. 在测试租户使用小样本 CSV 验证新建、同名更新、失败计数和凭证列；导入需要显式确认。
2. 使用测试账号创建 API Key，保存一次性密钥，验证描述、启停、删除和过期行为。
3. 在可回退的测试环境配置 2FA 策略，分别验证认证器、邮件、短信、备用码，以及强制首次绑定登录；启用前确认邮件/短信可用。
4. 使用已配置 IdP 与实际 Vue 域名验证 OAuth2 客户端、域名关联、授权、后端回调和 Vue 会话；若自定义 `loginProcessingUrl`，开发代理前缀必须匹配。
5. 使用测试 LwM2M/SNMP 设备验证保存后协议通信；TCP Gateway connector 不属于 Device Profile，本轮没有新增该后端能力。
6. 对围栏、传播、两类聚合及独立报警规则触发实际遥测/关系/条件，核对输出策略、报警创建/清除和调试事件。

## Git

AI 未执行 Git 写操作。

## 第二阶段：规则链与设备接入（2026-10-11）

- 初始工作树：第一阶段代码仍未提交，完整保留。当前源码/原生 UI 只读核对；Java、schema、权限、视频身份和网络拓扑未修改。
- `pnpm exec esno tests/tb43OnboardingRules.test.ts`：最终通过。执行真实序列化工具/API 封装及组件处理函数：metadata/version/扩展/队列/坐标/连接标签保留，入口/索引/循环拦截，克隆身份清理、历史跨链转换、嵌套配置保留，MQTT/LwM2M/SNMP 字段、凭证与摄像头分类，认领编码/请求体，持久化 RPC 请求与 OTA 扁平 DTO。
- 同一测试直接执行节点弹窗，验证取消不修改原配置、版本/队列/singleton 保留、新节点配置不污染共享默认值；直接执行预配组件，验证 X.509 PEM 写入 provisionDeviceSecret、旧字段清除、原有 Key/Secret 保留。
- 同一测试直接执行脚本弹窗与设备配置弹窗，验证迟到调试/测试/配置读取不覆盖新草稿，保存保留设备配置扩展和 version，关闭清理配置；编译 26 个组件的 script/template 并检查 import 顶层位置。
- `pnpm exec esno tests/tb43DailyManagement.test.ts`：第二阶段修改完成后再次通过，覆盖第一阶段共享表单、认证、代理、日志、协议及计算字段回归。
- ESLint：第一、二阶段合计 84 个新增/修改 TypeScript/Vue 文件通过；默认忽略的 build/options/oauth2Proxy.ts 单独使用 `--no-ignore` 通过。最后删除原始错误输出的规则链列表也单独通过。
- 最终全量 `pnpm run type:check`：退出 2，145 项诊断。使用实际 Git 修改/未跟踪文件列表交叉核对，本任务新增/修改文件诊断为 0；诊断仍位于未修改的地图/部件/Authority/VideoBinding/工具及测试等文件。没有独立运行 HEAD 基线，不将全量检查写为通过。
- 生产构建：最终退出 0，7422 模块转换，耗时 2m；包含最后移除规则链操作原始错误日志的修改。输出至被忽略的 node_modules/.cache/tb43-build，进程环境使用不压缩与 8GB Node 上限；缺少 .env.production 提示仍存在，但构建继续成功。未读取或创建本地密钥文件。
- `git diff --check`：最终通过，只有 Git 换行转换提示；治理脚本在待人工提交状态最终通过，1 个活动任务、4 个 Agent 执行配置。中央登记与 delivery.md 状态一致。

### 第二阶段未执行

- 浏览器端到端交互、复杂真实规则链保存/回读/执行、第三方云节点、物理协议设备、Edge 同步、真实网关接入、认领/转移、持久化 RPC 与 OTA 升级未执行；缺少本轮可使用的测试设备和外部服务配置，且没有自动操作共享环境和真实数据。
- 契约/组件测试证明本地请求格式和处理逻辑，不代替服务端运行与权限负例验证。本阶段未改 Java，未运行 Java 全仓库测试。

### 第二阶段环境验收步骤

以下操作由用户在测试租户和测试设备执行；保存、导入、转移、认领、删除与 OTA 都会改变后端数据。不要用生产设备验收。

1. **规则链往返**：租户管理员打开既有 CORE 链，记录节点数量、队列、配置版本和连接标签；移动零坐标节点、复制节点、编辑后取消。取消应不改变原节点。保存并重新打开，数量、未知配置和多标签保留；另一会话修改后保存应得到版本冲突提示。
2. **图校验与输出标签**：尝试 Input 连两个入口、空标签和环形连接，应被拒绝；修改输出节点 name，选择联动相关调用链后保存，在调用链核对标签。启用调试并发测试遥测，确认 IN/OUT/ERROR 筛选和最新输入；切换节点后旧输入不覆盖新草稿。
3. **导入/导出/EDGE**：导出单链后使用新名称导入，原链不被覆盖；批量导入先用少量测试链，核对每链结果及相互引用。出现部分失败先查列表再重试。选择 EDGE，验证根模板、自动分配、指定分配/解除，以及真实 Edge 接收和执行。
4. **节点执行**：对实际使用的 Slack/AWS/Azure/AI 配置测试账号，发送测试消息核对 Success/Failure、请求内容和超时；AI 验证模型对应响应格式、资源与 JSON_SCHEMA。TBEL 关闭时测试按钮应提示后端未启用。
5. **凭证与协议**：创建设备时分别选择 Token、MQTT Basic、X.509、LwM2M；保存回读并用相应客户端认证。MQTT 密码无用户名和错误 PSK Hex 应被拦截；SNMP V3 配置用户名/认证/隐私参数，用 SNMP agent 验证；CoAP/LwM2M 核对毫秒功耗参数。
6. **接入检查**：普通设备详情获取后端命令，检查实际域名/协议/端口；开始检查前已有遥测不应判定成功，检查后发送新遥测才通过。停止后不继续轮询，超时应显示未收到新遥测。摄像头不应显示凭证、接入命令或直接 RPC。
7. **预配与认领**：保存 Key/Secret 后重新打开应保持原值；用 `/api/v1/provision` 或 MQTT `/provision` 预配；再验证 X.509 证书链与 CN 匹配。客户账号使用测试设备名称与认领密钥认领，租户/客户解除认领；错误密钥/过期认领/错误权限应失败。
8. **归属与网关**：租户管理员分配/解除测试 Edge，使用测试租户 UUID 验证转移并核对关联数据。普通网关下载 Compose，真实网关通过 `v1/gateway/connect` 接入已有与新设备；扫描子设备，切换网关后应依 lastConnectedGateway 更新，Created 关系不被当作实时归属。
9. **持久化 RPC**：设备离线时发送 persistent 请求，设置 retries/expirationTime/additionalInfo；记录页看到排队状态，上线后核对执行与状态变化，再验证超时、过期、详情和删除。客户账号不应具有租户删除入口。
10. **OTA**：创建二进制及 URL 包，验证下载、校验和和失败上传重试不重复创建包；设备配置分配固件/软件、设备继承与覆盖，再执行设备请求/分块下载/实际升级并核对遥测状态。

执行结果只在实际运行后补记，不提前标为通过。更完整的实现范围与限制见 stage2-coverage.md。

## 第三阶段：剩余八组管理（2026-10-12）

- 完整保留第一、二阶段未提交代码。复用既有4.3 API，未改Java、数据库、权限、部署或生产依赖；未读秘密文件、重启共享服务、向真实设备发指令或发出通知。
- `node node_modules/esno/esno.js tests/tb43DailyManagement.test.ts`：通过，覆盖第一阶段认证/代理/日志/CSV/协议/计算字段与共享表单回归。
- `node node_modules/esno/esno.js tests/tb43OnboardingRules.test.ts`：通过，覆盖规则链往返/节点/调试生命周期及设备凭证/预配/RPC/OTA契约。
- `node node_modules/esno/esno.js tests/tb43EdgeManagement.test.ts`：通过，覆盖Edge CSV/凭证脱敏、下行内容、服务器属性保存锁、scope/详情迟到响应和5组件编译。
- `node node_modules/esno/esno.js tests/tb43Stage3Management.test.ts`：通过。执行真实工具、API适配及组件处理函数，覆盖网关UTF8/Base64/版本默认配置/凭证扩展、旧连接器改名与启停扩展、文件名冲突、CLIENT字符串回报、旧协议连续保存不撤销前次变更、AI九类提供商/聊天参数、遥测形状、移动密钥/版本/页面、VC范围、未应用JSON禁止发送、递归密码过滤、WEB空/部分配置克隆、通知迟到响应与SCADA动作确认/取消/并发/摄像头禁写/空RPC响应。
- 同一Stage3测试开启 `SCADA_BROWSER_PATH` 和Node WebSocket选项，使用系统Chrome的独立临时用户目录、随机调试端口、默认浏览器沙箱，实际通过完整原生bottom-flow-meter.svg标签渲染、动态颜色、禁用依赖极性、数组项条件、SVG.js/动画/°C→°F单位、脚本清理、未知XML与`]]>`元数据往返、平台Blob模块转换，以及跨页面/存储/WebRTC/网络/自身HTTP导航拒绝。测试没有登录或调用项目真实服务，不能代替页面交互端到端或全部符号行为验收。
- ESLint：实际Git修改/未跟踪列表中的146个TypeScript/Vue文件通过；被忽略的OAuth2代理使用`--no-ignore`单独通过。最后的FunctionEditor与Stage3测试单独复查通过；沙箱runtime/colors使用Node语法检查通过。
- 最终全量`pnpm.cmd run type:check`：包脚本报告退出2（终端包装返回1），142项诊断；与实际Git修改/未跟踪文件逐项交叉核对，新增/修改文件诊断0。剩余来自未修改的地图/部件/Authority/VideoBinding/工具及测试文件等；没有独立运行HEAD基线，不把全量类型检查记为通过。
- 最终生产构建`pnpm.cmd run build`：退出0，7431模块转换，耗时2m18s，包含最后FunctionEditor空值修正。进程环境不压缩、Node上限8GB，输出到被忽略的`node_modules/.cache/tb43-build`；缺少`.env.production`提示仍存在，但构建成功；没有读取或创建密钥文件。
- `git diff --check`：通过，仅换行转换提示。`scripts/validate-agent-governance.ps1`：最终待人工提交状态通过，1个活动任务、4个Agent配置。中央登记与delivery状态同步。日志仅保留在被忽略的`frontend/node_modules/.cache/tb43-stage3-*.log`。

### 第三阶段现场验收步骤（未执行）

以下使用测试租户、测试设备及对应服务账号；保存/同步/通知/远程命令等会改变外部状态，不用生产环境。

1. 网关：分别使用旧/新协议，连改两个连接器后检查第一次修改保留；停用再启用/改名，核对文件名、扩展、active/inactive scope；对照SHARED下发与CLIENT实际回报，验证部分失败、模板、日志、凭证同步与普通管理RPC。
2. Edge：CSV少量测试实例导入、客户归属、资源/根链分配与解除、同步/升级，核对真实Edge收发事件；不同权限账号验证拒绝，确认下行凭证内容始终遮罩。
3. SCADA：保存并重开测试符号；模拟预览不写数据。绑定普通测试设备/资产，读取属性/遥测/报警和手动读RPC，再确认属性/遥测/普通或持久RPC动作；切换实体/关闭页面后旧响应不污染。依赖完整仪表盘的动作/订阅必须有明确提示。
4. AI：为实际使用的提供商保存测试配置，验证聊天响应/错误/超时；错误和日志不显示密钥。
5. VC：使用测试仓库、分支和少量实体核对历史/差异、简单及复杂保存/加载、相关范围/同步策略、后台异步完成与跟踪恢复、自动提交；失败先核对后台任务，避免重复触发。
6. 移动：测试Android/iOS应用与包、OAuth2关联、应用密钥认证、布局及WEB_VIEW/CUSTOM页面、QR/深链/配置导出；真实移动客户端重开后读取配置一致。
7. 通知：测试Slack、Teams、Firebase配置与收件者；创建、预览及显式发送六通道模板，检查WEB空/部分配置、dashboard按钮和嵌套扩展；普通租户不能修改系统移动提供商。
8. 统计：触发测试用量与消息，核对后端API_USAGE_STATE/QUEUE_STATS实时与历史值、配额0、各服务实例及Edge指标；客户无管理员入口。

真实环境验收、服务端权限负例、完整页面端到端和其余符号的逐项行为尚未执行。缺少本轮可使用的测试设备/外部服务配置，且没有自动改变共享环境。没有修改后端，未运行Java全仓库测试。当前测试不构成ThingsBoard全平台100%兼容证明。

## 实体版本控制首次进入修复（2026-10-12）

- 用户反馈首次点击提示`No entity version control settings provisioned!`。当前后端Git队列在需要仓库且设置不存在时抛此错误；Vue首页此前直接GET分支。修复先通过既有`/api/admin/repositorySettings/info`检查状态，未配置时打开设置页、不查分支/版本、不自动初始化仓库；保存或移除配置后重新核对状态并刷新目录，未配置时禁用版本保存和自动提交。
- `node node_modules/esno/esno.js tests/tb43VersionControlInitialization.test.ts`：通过。执行真实首页与设置SFC处理函数，验证未配置时只查info、不发分支/版本请求、不自动写设置；已配置时顺序查询info→分支→历史，移除后清理目录；保存/移除发出变更事件刷新父页，保存后清理密码；权限/网络错误保留为失败而不是“未配置”；卸载后迟到info不继续请求；两个SFC编译通过。
- `node node_modules/esno/esno.js tests/tb43Stage3Management.test.ts`：通过，第三阶段共享组件与管理流程回归。此次未设置浏览器路径，因此本次没有重跑SCADA实际浏览器验证；前述浏览器证据保持其原日期与范围。
- 本次两个Vue文件与新增测试ESLint通过，差异格式检查通过。测试使用假的仓库地址/密码和mock API，没有读取用户凭证、创建远程仓库或执行Git写操作。真实远程仓库访问与保存仍由用户现场配置验收。
- 最终全量类型检查仍报告142项未修改文件诊断，本次及本任务新增/修改文件诊断0；全量检查不记为通过。生产构建退出0、7431模块转换；日志位于被忽略的`frontend/node_modules/.cache/tb43-vc-initialization-{typecheck,build}.log`。最终治理校验和差异格式检查通过，活动登记恢复待人工提交。
