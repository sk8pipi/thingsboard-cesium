# 验证记录

## 2026-10-07 详情角标与播放器周期重建排查

- 代码确认CameraMonitorPopup把undefined streamOnline当成离线，且其变化仍触发initPlayer/destroyPlayer。新增002～020仅上报设备心跳，不上报与用户手动匹配可能错位的流遥测；因此不能把缺失值解释成媒体离线。运行时加载另将设备offline强制覆盖Video API的流online，现按既有独立状态约束修正。
- 详情角标改为实际播放器事件驱动：playing显示视频播放中、pause暂停、waiting缓冲；无播放事件时区分媒体在线/离线/未知，加载和错误分别展示。移除streamOnline初始化监听与离线起播拦截；绑定失效、UUID/URL/会话变化仍销毁和释放原播放器。手动媒体状态/截图方式不变。
- 对002的MediaMTX视频包做45秒只读ffprobe：1123个有效PTS，首-1.641878秒、末43.315700秒，跨度44.957578秒，时间戳回退0次，跨越两个20秒片段循环。初次CSV解析遇到附带空列/N/A，未作为证据；最终用JSON并过滤缺失PTS成功。该结果只证明上游时间连续，不能代替用户端HLS currentTime连续性。画面CLIP计时归零来自20秒预编码片段，仍保持原模拟方案。
- cameraBindingRevocation.test.ts最终退出0，执行实际SFC setup，覆盖未知状态、实际播放/暂停/缓冲、流遥测true/false/undefined翻转时同一HLS实例/不清空video/不释放会话、设备离线但Provider在线、新会话离线旧遥测不阻止起播，以及解绑/致命错误后的迟到事件不恢复播放标签；已有手动查询/后台校验/截图/UUID回归保留通过。修改文件ESLint、治理与diff检查退出0，未扩大为全量类型检查或生产构建。
- Edge检查连接重试后仍失败，未操作真实页面、绑定或源；本轮无浏览器截图/连续播放现场验收。宿主80及18081端口清单探测超时，未据此修改媒体服务；未读取秘密文件、重启共享服务或执行Git写操作。刷新前端后需现场确认用户播放器底部计时；当前证据不支持宣称所有计时归零已消除。建议提交说明：fix: 根据实际播放显示监控状态并保留播放器。

## 2026-10-07 源目录恢复与启动单次自恢复

- 初始工作树干净，用户提交b72ea97包含此前视频绑定实现。19个新增模拟源及心跳容器运行，后端8080/前端5173监听正常；WVP容器Up，但18978连接失败、18080受保护目录404，运维程序正常登录失败。当前日WVP文件日志有RedisLoadingException及Application run failed；仅抽取异常类别/标记，不输出原日志。Redis当时已healthy，WVP仍保持启动失败状态。
- 仅docker restart现有polaris-wvp容器后，真实validate退出0：目录API JSON401、首页200。通过Docker注入凭证的只读check对002～020全部返回check-ok，原代理ID2～20仍在，无重新登记或修改源。
- Edge原设备sim-camera-002抽屉点击刷新源列表后连接错误消失，实际DOM含20条virtual-oilwell-cam源。该设备仍未绑定，001仍显示既有设备占用。证据backend/application/target/video-source-catalog-restored-20261007.jpg。
- 进一步只预览002：真实浏览器1280×720、readyState4、paused=false、currentTime34.382秒。未勾选确认、未保存绑定；停止预览，通过刷新绑定确认放弃本次选择，草稿清空、现存绑定保持。目录显示未运行表示WVP未拉流，不表示源目录丢失，预览会按需起流。
- 管理脚本start/restart新增Ensure-WvpApiReady：先保持原有API等待；失败时检查本Compose项目Redis容器健康状态，仅healthy才restart polaris-wvp一次，随后再次等待，仍失败则退出。成功/Redis未就绪/Docker查询失败均不重启；validate仍只读。无需读凭证或改部署拓扑，不重启后端、ZLM或其他模拟器。
- Windows PowerShell5实际AST加载函数的定向测试退出0，覆盖原JSON401/拒绝连接/HTML/404/重试/截止，以及Redishealthy/starting/unhealthy/空/查询失败、ready不重启、仅重启WVP一次、恢复后再检查和永久故障退出。真实validate再次通过。未故意制造共享Redis故障或完整执行start/restart重建容器；自动恢复写路径使用mock，现场恢复通过相同目标的单次docker restart验证。
- 没有修改Java/Vue业务代码，因此未重复其单元测试、全量类型检查或生产构建。未修改设备/代理/视频绑定或秘密文件，未执行Git写操作。建议提交说明：fix: Redis就绪后恢复启动失败的WVP。


## 2026-10-04 手动状态/截图与19路模拟准备验收

- CameraVideoOperations打开不自动更新媒体状态或取截图；按钮触发后显示上次查询。播放期后台10秒校验独立运行，既不覆盖展示，也不阻塞手动查询。cameraBindingRevocation回归及ESLint退出0，覆盖后台/手动并发、迟到结果、502静默、404撤销、源更换、新会话、关闭与播放器不重复初始化。
- WVP正式API幂等登记002～020，代理ID为2～20；重复执行register均返回register-ok，无覆盖或重复。19个独立FFmpeg容器及单个心跳发布容器运行。批次启动脚本完整执行成功，既有片段复用，原001保留；已恢复原001状态发布容器。
- PostgreSQL只读核验：目标租户新增设备19、monitor配置19、local-demo-gateway关联19、视频绑定0。Gateway重启后和浏览器候选预览后再次核验均为19/19/19/0。设备通过Gateway正常创建，无本轮直接数据库写入；未分配客户、未建立地图点位。
- 初次逐路解码成功但发现音频重复DTS警告；最终使用视频复制、连续AAC采样时间及RTSP max_delay=0。最终002～020逐路2秒HLS解码全部退出0、无警告；020额外跨循环25秒解码通过、无警告。
- 故障隔离：仅停止020源，002连续25秒解码成功；finally恢复020，再次WVP启动及最终解码通过。未停止原001或更改已有绑定。
- Edge管理页实际显示新增monitor设备及全部20条源，002～020可选，001准确显示原sim-camera-001占用。020候选PREVIEW真实解码1280×720、readyState4，进度20.629秒到47.499秒持续增长。仅预览，未勾选确认、未点击保存；停止预览并刷新页面清除草稿。证据：backend/application/target/camera-batch-ready.jpg。
- 8CPU主机实时编码11路接近CPU上限后改为预生成编号片段。优化后的抽样18路运行进程各约3.3%～3.9%单核CPU、7.1～7.3MiB内存（020正处故障隔离停止期）；19路总容量不据此外推真实摄像头或多窗浏览器能力。画面20秒循环且标注CLIP，不是现场实时时钟。
- 运维Python2项测试通过：精确源身份与配置冲突不覆盖；19个心跳payload唯一且无绑定、路由URL、位置或伪造媒体状态。4个PowerShell脚本AST检查通过，Compose正常创建/复用容器。
- 本轮不修改后端公共接口/schema/生产依赖。没有重新运行后端全套测试、全量类型检查或生产打包；前述151个既有类型错误限制仍保留。已有Edge用户地图标签调试连接未附加，因此手动面板与解绑撤销以实际SFC回归验证，不能声称本轮完成普通客户地图现场验收。未进行长期稳定性或19个浏览器播放器同时解码压测。
- 最终治理检查通过（活动任务1、Agent profiles4），git diff --check退出0；Docker最终确认新增源容器19个和批次心跳容器均运行。关闭最后一次预览后WVP可能按既有观看会话策略停止目标拉流，正式目录仍保留，后续预览/绑定播放会重新起流；不把该按需状态当作源丢失或占用。
- 前阶段只读复核未发现阻塞项；本轮最后的独立复核因执行配额未完成，主Agent核对最终实现与验证。未读取本地密钥；WVP运维程序通过Docker注入配置正常认证且只输出安全结果。未执行Git写操作。


## 2026-10-04 用户监控点位周期性重播修复

- 根因：MapHome接收运行数据推送/刷新后，syncOpenPopupsFromAssignedTemplate替换selectedCameraRuntime对象；CameraMonitorPopup的watch以单getter返回新数组，Vue将新数组视为变化，即使设备UUID、会话、HLS地址及在线值全部相同，也调用initPlayer销毁并重建播放器。
- 回归先在原代码失败：连续6次仅FPS/码率变化产生7个HLS实例（应为1）。修改为Vue多数据源watch，对各播放字段逐项比较，并在nextTick后取消已被后续变化或卸载失效的初始化。状态文案仍更新，播放字段真正变化和绑定撤销仍执行原生命周期。
- 修复后cameraBindingRevocation.test.ts通过：状态替换不创建播放器、不清空video、不释放会话，码率显示仍更新；原502保留、解绑404关闭、迟到事件、源更换、新会话及UUID身份回归通过。
- ESLint最初只报告修改行的CRLF格式，使用--fix修正后退出0；治理校验和git diff --check通过。未运行全量类型检查或生产构建，本轮仅修改播放器watch和定向回归。
- 本轮没有修改API、后端、真实绑定或共享服务。尝试连接已有Edge地图页超时并报告调试连接未附加，未进行页面操作或取得实际连续播放证据；自动测试使用实际SFC setup及Vue响应式、模拟媒体对象，不等同现场解码验收。

## 2026-10-04 解绑重绑后的 HLS 冷启动预览修复

- 现场复现：停止预览并等待源回收后，再点击当前源试播，Video API 已返回会话，但浏览器记录 `networkError / manifestLoadError / 404`，立即结束预览。WVP 起流响应不代表 ZLM 首个 HLS 清单已经生成；本机 hls.js 默认不重试 4xx。该源成功播放时为1280×720，不能将这次失败归因为编码不兼容。
- 修复仅在管理员预览播放器内：首帧前的清单404最多重试8次，间隔1秒；保留同一会话和 Video API 原始 URL。首帧等待仍最多25秒，停止/换源/卸载销毁播放器并取消请求。401/403、解析及编码错误不作为冷启动404重试；致命错误只记录白名单类别/状态码，不记录 URL、凭证或上游正文。
- `monitorVideoBindingRender.test.ts`、`monitorVideoBindingView.test.ts`、`monitorVideoBinding.test.ts`、`monitorVideoBindingContracts.test.ts` 均通过；修改组件和Render测试 ESLint通过。新增实际SFC渲染回归覆盖404重试、次数上限、401/403不重试、首帧后结束容错、停止及新预览的旧回调失效、25秒超时和耗尽重试后释放。未改后端/接口/数据库，未重复后端测试或生产构建；原全量类型检查限制仍保留。
- 本次起初 Docker 视频容器全部停止，导致播放接口失败；按Redis健康后启动WVP的顺序恢复已有Redis、ZLM、Nginx、WVP、MediaMTX、模拟摄像头和注册器容器，WVP受保护接口返回401证明API就绪。未重建容器/卷、未启动其他传感器模拟、未重启ThingsBoard，未读取本地密钥。
- 修复后真实 Edge 当前绑定冷启动试播成功，readyState=4、1280×720、进度14.849秒且无新增致命HLS错误。截图：`backend/application/target/video-preview-cold-start-fixed.jpg`。本轮不解绑/保存真实设备，仅执行预览，保留当前绑定。
- 独立候选预览同样成功：readyState=4、1280×720、进度43.383秒，无新增致命HLS错误；验收后停止预览并取消更换，保留原绑定。共享资源操作结束。

## 2026-10-03 唯一源实际转绑验收

用户明确批准转绑；真实占用来自Tenant中的另一台同名camera设备，不是孤儿记录或观看会话。已事务校验版本/租户、备份后仅解除该映射，经当前租户已有页面预览和保存到monitor设备。刷新绑定成功，数据库查询只剩目标UUID一条启用绑定。候选预览成功；保存后的第一次正式试播失败，重试后真实浏览器1280×720、readyState4、播放进度13.079→30.722秒，HLS清单200且含分片。验收后停止预览，正式绑定保留。没有生产代码改动，未重复单元测试；具体ID、备份、截图和会话边界见source-reassignment.md。

## 2026-10-03 源占用与解绑播放器回归

- 只读确认 `occupied` 来自绑定表，与上游 online、readerCount、播放会话无关；旧查询不检查设备是否存在以及设备租户是否仍与绑定一致。新查询联结 device 排除这两类无效历史占用，不删除真实数据，也不放开真实跨租户/禁用绑定的占用。
- 已打开地图播放器的状态轮询此前仅显示404错误，不销毁播放器。现绑定失效或源改变时通知父弹窗清空播放 URL、销毁 HLS/原生视频、释放 LIVE，阻止迟到 HLS/截图响应恢复画面。保留正常502错误提示；同 UUID 新会话可重开。同键遥测刷新不会解除失效标记。
- 新打开现存 UUID 的点位不因未绑定而按名称使用别的摄像头；设备查询网络/500错误也不再触发身份替换。既有403/404历史迁移合同未改，旧属性 URL 仍不用于播放。
- `mvn -pl application test '-Dtest=VideoBindingOccupancyTest,VideoBindingMutationTest,VideoSourceManagementTest,VideoPlaybackSessionManagerTest' '-Dlicense.skip=true' '-Dapi.version=1.44'`：21项，失败/错误/跳过0，BUILD SUCCESS（2026-10-03 15:51）。仅本次进程设置 DOCKER_API_VERSION=1.44，解决仓库现有 Testcontainers 与 Docker29 默认 API 不兼容；未升级生产依赖或改 Docker 设置。首次不带兼容参数时测试容器启动失败，不能算通过。
- 新 `VideoBindingOccupancyTest` 使用隔离临时 PostgreSQL13 容器，覆盖有效禁用绑定、已删除设备、设备转租户、真实其他租户、解绑重绑，以及服务解绑失效 LIVE 后拒绝旧绑定快照起播。仅测试数据库模拟删除 FK，绝未改应用数据库。
- 前端 `monitorVideoBindingView.test.ts`、`monitorVideoBindingRender.test.ts`、新增 `cameraBindingRevocation.test.ts` 全通过；最后一项执行实际 SFC setup 和运行时服务，覆盖502保留/404关闭、旧事件/截图、换源、新会话、同键刷新、旧设备错误及无绑定 UUID 不回退旧 URL。修改文件 ESLint --fix 后退出0，再次执行三项回归通过。
- Edge 已登录设备页可读：sim-camera-001 当前无绑定，源 virtual-oilwell-cam-001 在线且 occupied；新解释文字已呈现，但现有可读摄像头目录未给出匹配的占用设备。没有查看认证令牌或真实数据库，所以不能宣称实际占用必然是孤儿映射。未改真实绑定或强占其他设备源。
- 当前后端仍为用户启动的 PID36024。2026-10-03 精确 Stop-Process 在确认8080和java后被 Windows拒绝访问，未停止旧服务、未另起第二实例。已通过异步问题请用户从原终端重启；新版后端现场占用和真实播放验收待重启。生产构建退出0（5m40s），仅本次进程设置VITE_BUILD_COMPRESS=none；仍有既有.env.production缺失提示。最终治理校验及git diff --check通过，测试容器已退出，共享资源登记已释放。未执行Git写操作。

初始工作树干净；前任务用户提交 7eefbd9 已核实。主 Agent 唯一代码写入，子 Agent 独立只读调查及复审。

## 2026-10-03 目录不可用现场诊断

- 后续用户上传的日志已变为502；8080确认新PID36024（14:21:37启动），用户给出响应message为WVP login failed。无凭证探测WVP内部18978及代理容器到WVP均Connection refused，外部18080的API为404（首页仍200）。只筛选日志异常类型，发现RedisLoadingException；未输出原始日志或配置。
- 在Redis healthy之后重启现有WVP容器，内部端口及外部18080的受保护目录API均恢复JSON401。没有重启ThingsBoard或nginx，没有改密码、真实源/绑定或容器/卷结构。当前容器直接Java ENTRYPOINT，未使用旧wvp-entrypoint.sh；Compose已有Redis service_healthy依赖，但此前手动docker start绕过该等待。
- 修改video-platform/manage-video-platform.ps1：start/restart在Compose之后等待受保护目录API返回JSON401；validate同时验证后台API及首页，连接失败/HTML/404均不误判为成功，超时使用固定安全说明。新增scripts/test-video-platform-readiness.ps1加载实际函数测试，不读取环境文件或执行Compose，覆盖JSON401、拒绝连接、HTML200、HTML401、404、恢复重试与截止失败，Windows PowerShell5执行通过。
- 真实 `powershell -NoProfile -ExecutionPolicy Bypass -File video-platform/manage-video-platform.ps1 -Action validate` 退出0：API JSON401、首页200；PowerShell7执行实际就绪函数同样通过。这里未认证，不能证明登录凭证有效、源目录非空或浏览器视频已恢复；已请用户刷新并反馈。未改前后端业务代码，因此未重复运行其单元测试/打包。
- 新增就绪检查后git diff --check通过（仅已有换行提示），治理校验通过；本轮共享环境操作结束并释放占用，现场目录验收仍待用户刷新反馈。未执行Git暂存/提交/推送或GitHub操作；本轮脚本修复建议独立提交：`fix: 检查WVP后台API就绪状态`。
- 保留当前全部未提交修改，当前主 Agent 单独检查和恢复环境。起始 Docker Desktop/引擎未运行，Linux engine管道不存在，18080无监听。8080 Java进程 PID 33260 启动于2026-10-02 17:51:11；共享目录版本 VideoCameraService.class 生成于22:00:52，项目未启用devtools自动重载，运行进程仍需重新加载代码。
- 启动已安装的 Docker Desktop 后引擎版本为29.4.0；通过 docker start 启动现有 tb-video-validation 的 redis、polaris-media、polaris-nginx、polaris-wvp 四个容器，未重建容器或卷。WVP入口 http://127.0.0.1:18080/ HTTP 200，四容器运行、Redis healthy。首页可访问不代表认证目录或播放器已验收；模拟摄像头、注册器和其他模拟设备容器未启动。
- 试图终止精确8080监听Java进程被Windows拒绝访问；命令在该步退出，后续仓库启动脚本及新的后台进程未执行。旧后端仍在，需用户在原终端Ctrl+C，再执行 scripts/start-thingsboard-video-local.ps1，完成后刷新源列表。当前实际 sources 响应状态码/message仍待用户反馈，不能将通用页面提示认定为具体上游错误。
- 前端补充旧版 owner 规则、WVP目录组件缺失的固定安全说明；旧版提示要求更新并重启后端，不要求填写owner；未知目录响应正文仍不显示。pnpm exec esno tests/monitorVideoBindingRender.test.ts 和 monitorVideoBindingView.test.ts 均通过；实际SFC渲染回归覆盖上述分支、未知响应保密及原试播/草稿隔离。
- 修改的VideoBinding.vue和Render测试ESLint通过；git diff --check退出0（仅既有CRLF提示）；治理校验通过。未修改后端代码，未重复上轮已通过的23项后端测试或生产打包。
- 未读取/修改本地秘密文件、Token或容器环境，未执行数据库迁移、真实源/绑定变更或Git写入。当前现场验证仍未完成，共享环境变更已结束并释放中央登记占用。

## 2026-10-02 临时共享视频目录

用户批准向租户管理员展示当前 WVP 全部安全 StreamProxy 源，并同步允许未占用源预览及保存；系统设置页暂缓。主 Agent 单独实施，保留之前所有未提交修改。

- 后端：`mvn -pl application test '-Dtest=VideoSourceManagementTest,WvpVideoProviderTest,VideoControllerManagementTest,VideoBindingMutationTest,VideoPlaybackSessionManagerTest,VideoControllerApiContractTest' '-Dlicense.skip=true'`，2026-10-02 22:02 BUILD SUCCESS，23项，失败/错误/跳过均0，主代码与测试代码编译通过。
- 新增/更新覆盖：无 owner 的不同租户读取同一完整目录，保留在线/离线/占用和分页搜索；不同租户的候选预览保持 tenant/device/user 所有权，占用源拒绝；兼容保存先检查代理存在；服务未启用仍返回真实错误而非空目录；跨租户设备写入/解绑在设备锁检查拒绝；管理接口保持 TENANT_ADMIN、Device WRITE 与 monitor 资格。原版本、占用、会话共享/释放和安全 DTO 回归保留。
- 前端：Render、View、Contracts、helper 四个视频绑定回归脚本均通过。View 新增在旧搜索/第4页状态解绑后请求 page=0、query为空、旧源仍可选并以首次绑定版本重绑；Render 不再要求 owner 或租户 UUID，保留真实服务未启用提示、未知上游正文保护、当前绑定试播与用途隔离。
- 修改的 VideoBinding.vue、Render/View 测试 ESLint 通过（先发现两处测试断言格式问题，修正后重跑通过）。PowerShell 启动脚本 AST 语法检查通过；治理校验通过。生产代码、YAML 和启动脚本已无 owner 字段读取或设置提示。
- 未重新执行生产打包和全量类型检查：本轮前端仅修改文案和解绑状态复位，无导入/构建变更，已执行实际 SFC 编译/渲染、状态和 HTTP 回归。此前全量类型检查151项既有错误与生产环境文件缺失限制保留，不能视为本轮全量通过。
- 未读取/修改 .env.video.local 或其他真实凭证，未执行启动脚本、共享服务重启、真实目录请求或绑定写入。测试使用 mock/测试 HTTP 响应，不代表原现场视频源已恢复；服务更新后需检查 WVP StreamProxy 实际目录及浏览器播放。仅 ZLM 注册源和直接 GB 通道不在本轮发现范围。
- 本策略允许各租户管理员查看和试播未占用源，源隔离暂缓；设备租户权限仍保留。只更新代码和中文合同，无 schema、依赖或运行环境迁移，未执行暂存、提交、推送或 GitHub 操作。

## 已执行验证

- 后端：`mvn -pl application -am test '-Dtest=MonitorDeviceProfileTest,MonitorProfileServiceProtectionTest,VideoControllerManagementTest,VideoPlaybackSessionManagerTest,VideoSourceManagementTest,VideoBindingMutationTest,WvpVideoProviderTest,VideoControllerApiContractTest,VideoAdvancedValidationTest' '-Dsurefire.failIfNoSpecifiedTests=false' '-Dlicense.skip=true' '-Dskip.yarn=true' '-Dskip.installyarn=true'`，2026-09-30 17:49 BUILD SUCCESS。common/data 3、dao 2、application 22，共 27 项，失败/错误/跳过均为 0。
- 后端覆盖：系统角色伪造及变更保护、跳过常规校验时的服务保护、删除/设默认保护、幂等创建和同名冲突、管理端权限与实际角色、owner 在上游请求前失败关闭、源安全投影及代理身份重校验、陈旧版本与不同节点占用保护、保存失败不失效会话、预览/直播用途和用户隔离、换绑后的原会话释放、共享源复用、失败起播清理及启停同锁。
- 前端：`pnpm exec esno tests/monitorVideoBinding.test.ts`、`pnpm exec esno tests/monitorVideoBindingView.test.ts`、`pnpm exec esno tests/mapDeviceProfile.test.ts` 均通过。第二项挂载实际 Vue 组件，覆盖未验证保存取消、画面确认保存、冲突保留绑定/草稿、同源节点刷新、离开取消、选择失效旧确认及卸载释放；第一项覆盖异步预览迟到释放和角色默认/显式规则；地图回归保留旧 camera 和显式模板规则。
- 本次全部修改的前端 API、设备/配置/地图组件、辅助服务及两个新测试文件 ESLint 通过。
- 全量 `pnpm run type:check` 未通过，日志共 151 个 TypeScript 错误，涉及既有告警、原生部件测试和 camera-adapter 的 mqtt 类型依赖等；未发现本次视频绑定及地图角色修改文件的错误。
- 独立复审：最初 P1 同名冲突阻断配置目录、P2 失败起播清理和 P2 同源节点更新均已修复。复审重新执行两个视频绑定前端测试通过，未发现新的 P0/P1 阻塞问题。
- 前端生产打包：在独立构建进程设置 `$env:VITE_BUILD_COMPRESS='none'; pnpm run build` 后退出码 0，Vite 在 2m50s 完成编译和资源输出。未修改生产环境文件；由于既有 `.env.production` 缺失，这仅证明资源可打包，不代表部署环境配置齐备。
- 最终治理脚本 `scripts/validate-agent-governance.ps1` 通过（活动任务 1、Agent profiles 4）；`git diff --check` 在清理空白后通过。

## 未执行及限制

- 更新了设备配置 DAO/控制器原有数据库集成测试的初始配置数量预期，但未运行依赖真实数据库的集成测试；绑定事务锁和并发占用仅有单元验证及代码审查，尚无真实 PostgreSQL 并发验证。
- 未重启共享服务，未读本地密钥文件，未改变真实设备绑定；未进行部署版 WVP 目录及 HLS 解码、浏览器完整抽屉交互和实际大屏播放联调。
- 当前支持 WVP StreamProxy、同源 HLS/main；浏览器编码兼容需实际预览确认。会话及设备锁为单应用进程；未做多实例一致性或长期设备/源变动的内存容量验证。
- 默认生产构建缺少既有 `.env.production`/`VITE_BUILD_COMPRESS`；实际部署仍需补齐生产环境配置。本次仅在构建子进程设置非秘密压缩选项以完成打包验证。

## 手工验收入口

1. 更新后端与 Vue 前端后，保持服务端 WVP 接入正常，不需要 `VIDEO_WVP_OWNER_TENANT_ID`。2026-10-02 用户批准临时共享目录；两个租户管理员均应在自己的 monitor 设备看到相同 WVP 全目录，设备权限与占用保护保留。确认原源已登记在 WVP StreamProxy，而非仅 ZLM 运行流。
2. 租户管理员打开设备配置目录，应出现不可改名/删除/设默认的系统 monitor；若原有普通 monitor，先重命名该普通配置，再刷新。
3. 将监控设备所属配置选为系统 monitor，从设备列表打开已有抽屉，进入“视频绑定”。
4. 搜索/翻页选择现有代理源，试播并勾选画面确认，再保存；无画面确认时检查显式未验证保存提示。刷新确认保存持久化。
5. 更换源、解绑和关闭抽屉时检查预览释放；解绑清空搜索并回到第一页，原源仍存在且可重绑。两个管理员陈旧版本保存应冲突，同一源不能被其他设备再次绑定；其他租户设备不可修改，普通客户用户不能配对。
6. 新建或恢复该设备的地图点位，应默认视频入口；有显式模板规则时以规则为准。点击已有监控点验证播放与关闭释放。绑定本身不会自动创建点位。

## 2026-10-02 本地启动构建修复

- 用户反馈启动脚本执行共享模块构建时，DeviceProfileServiceImpl 第 317 行 @Override 编译失败。源码接口已有 ensureMonitorDeviceProfile；javap 显示工作区 target/classes 含该方法，本地 Maven 缓存 dao-api-4.3.0-RC.jar（时间为 2026-06-19）不含该方法。
- 根因：脚本仅选择 common/data 和 dao，没有同时构建依赖模块。此前验证使用 -am 的 Maven reactor，同一次编译使用工作区接口，因此没有发现本地启动路径读取旧安装包的问题。
- 修复：共享模块 install 添加 -am，从当前工作区构建并安装 common/dao-api 等依赖。不删除 @Override、不改变接口和业务行为，不清空整个 Maven 缓存。
- PowerShell AST 语法检查通过；治理校验通过。与修复脚本完全相同的 `mvn -pl 'common/data,dao' -am -DskipTests install` 于 2026-10-02 17:13 BUILD SUCCESS（14 个模块、2m40s）。安装后 javap 确认本地 Maven dao-api JAR 已含 ensureMonitorDeviceProfile。该构建跳过测试执行，完成主代码/测试代码编译与包安装。
- 不带 -am 的 `mvn -pl application -DskipTests compile` 退出码 0、BUILD SUCCESS，验证应用从更新后的本地 Maven 仓库解析依赖。未运行 Spring Boot 服务或连接真实数据库。
- 只读 Docker version 确认客户端 29.4.0，但 dockerDesktopLinuxEngine 管道不存在、Server unavailable。该故障与 Java 接口不匹配独立；未启动或重建 Docker/共享服务。
- 本次未读取本地密钥文件，未执行完整启动脚本、数据库迁移或真实绑定修改。

## 2026-10-02 当前源试播及其他功能修复

用户反馈“试播当前源”无反应。代码检查确认该入口依赖 currentSource，目录授权/元数据失败时禁用；试播状态位于抽屉下方，旧实现也没有自动定位或自动播放被拒绝的提示。未连接到用户实际浏览器会话，不能把该结论视为现场具体失败原因已全部确认。

### 已修复

- 当前绑定按已存设备 UUID 调用既有 LIVE play，目录暂不可用仍可试播；候选仍使用独立 PREVIEW。显示加载、滚动到播放器、等待 HLS manifest 后播放，自动播放拒绝后提示手动播放，真正开始播放后清除提示；25秒没有首帧明确失败并释放会话。
- 解绑接口版本参数此前被实际 HTTP beforeRequestHook 从 params 转成请求体，后端 @RequestParam 收不到而400。现显式 URL 查询参数，保留乐观锁。
- 当前无绑定状态也提供刷新绑定，首次保存409可在草稿放弃确认后重新载入。
- 抽屉设备、配置角色和凭证请求每个 await 后检查代次，关闭/卸载失效旧响应，避免 A 迟到覆盖 B。
- 同 provider/app/stream 保存保留原 PTZ/录像设备、通道编号，换源清空；媒体节点仍来自上游。目录只过滤单条非法路由，合法候选保留，上游分页 total/hasNext 不变。

### 已执行

- `mvn -pl application test '-Dtest=VideoSourceManagementTest,WvpVideoProviderTest,VideoControllerManagementTest,VideoBindingMutationTest,VideoPlaybackSessionManagerTest' '-Dlicense.skip=true'`：BUILD SUCCESS，17项，失败/错误/跳过0；同源编号和换源清空、混合坏源页为新增回归。
- `pnpm exec esno tests/monitorVideoBindingRender.test.ts`：实际编译并渲染模板，验证真实按钮点击、目录故障不禁用当前播放、video ref、HLS manifest、首帧超时、自动播放提示/清除、草稿保留与两种会话分别释放。
- `pnpm exec esno tests/monitorVideoBindingContracts.test.ts`：执行实际 HTTP 参数转换，确认解绑 query 仍在 URL、源预览仅发送安全身份；挂载设备抽屉 setup，验证设备/配置响应迟到和卸载隔离。
- 原 `monitorVideoBindingView.test.ts`、`monitorVideoBinding.test.ts`、`mapDeviceProfile.test.ts` 均通过。本次修改前端文件及两个新增测试 ESLint 通过。
- 全量 type:check 仍151个既有错误；本次组件/API及新增测试文件无错误。最终生产打包退出码0（2m49s），输出产物 VideoBinding-Cukicc0q.js 包含最终 onPlaying 事件处理；构建仅临时设置非秘密 VITE_BUILD_COMPRESS=none，未改环境文件。仍有既有 .env.production 缺失提示，打包通过不代表部署环境配置齐备。
- 独立前端复审重跑 Render/Contracts 均通过；后端复审核对两份9项报告。已报P1/P2均关闭，未发现新增P0/P1；diff空白检查通过。
- 最终活动状态更新为待人工提交后，治理脚本通过（活动任务1、Agent profiles 4），git diff --check 通过；Git 提示已有文件 LF/CRLF 转换，未发现空白错误。

### 验证范围与现场步骤

- Browser inventory 中 Edge 扩展连接失败，无可读已登录页面；没有读取 JWT、设备凭证或本地密钥，也没有直接绕过 UI 访问认证会话。组件媒体对象和WVP为mock，真实浏览器HLS解码、接口/PostgreSQL并发尚未联调。
- 前端180秒到期释放两种试播；LIVE 后端 TTL 仍为直播配置（默认900秒），停止请求失败不能宣称180秒一定后端回收。候选 PREVIEW 后端最多180秒。
- 更新后端后刷新 Vue 页面，进入视频绑定，点击当前试播应立即有加载反馈并定位播放器；无画面会明确提示。更换/保存/解绑及快切设备按上述回归场景现场验收。没有改真实绑定、重启共享服务或执行 Git 写操作。

## 2026-10-02 浏览器警告定位与组件注册修复

- 用户日志归纳：loading 指令重复注册1次；VideoBinding 的10种组件解析失败各10次；源目录GET返回503两次。同一解析警告随重渲染重复，不代表100个不同问题。
- 组件问题为本任务实现遗漏：registerGlobComp 仅全局安装 Input、Button 和终端，没有 Ant Design Vue 全量安装或自动组件解析。已为视频绑定页10种缺失组件和设备配置列表的同名冲突 Alert 增加局部导入。
- 前轮 Render 测试把全部组件模拟为全局注册，掩盖实际页面缺少导入。现仅模拟实际全局 Button/InputSearch，其余由局部导入获取；编译产物必须只对上述两个全局组件调用 resolveComponent，并检查配置冲突提示不依赖全局 Alert。
- Render、View 回归及3个本次修改文件 ESLint 通过。生产打包退出码0（3m14s）；构建仅临时设置非秘密 VITE_BUILD_COMPRESS=none，仍提示既有 .env.production 缺失，未修改环境文件。最终治理校验（活动任务1、profiles 4）及 git diff --check 通过。
- loading 的独立原因：main.ts 先安装 ElementPlus（注册 loading），后调用项目 setupLoadingDirective（注册同名自定义指令）；模块布尔标记只防止自定义函数重复调用，不防其他库先注册。现有顺序最终使用项目指令，本轮未改其行为。
- sources 503 为真实接口错误，粘贴日志无响应正文，不能确定现场具体配置原因。源码允许目录 owner 未配置、WVP 未启用或必要凭证缺失返回503；应从该请求的响应 message 确认。仅源目录503不等于已有绑定的 LIVE 播放接口失败。未读取本地密钥、认证会话，未修改环境归属或真实绑定，未重启共享服务。

## 2026-10-02 解绑后找不到原源的诊断

- 用户确认页面显示503合并提示，尚未提供 sources 响应原始 message 和所属租户 UUID。此提示确认目录请求失败，不能独自区分 owner 缺失、WVP 未启用或接入配置缺失。
- 只读代码检查：deleteSelection/deleteBinding 仅删除 video_camera_binding 并失效LIVE；Provider stop 使用 /api/proxy/stop，WVP本地源码对应 removeStream 仅更新 pulling=false/media_server_id=NULL/stream_key=NULL，保留代理目录记录。目录请求不传 pulling 筛选，离线源保留。未知真实上游源目录状态不能仅靠本地源码推定。
- Docker ps 显示 WVP、ZLM、模拟源及 registrar 运行中，未重启服务。原模拟源 virtual-oilwell-cam-001 的本机 HLS 请求200，清单以 #EXTM3U 开始并包含 #EXTINF；首次 PowerShell Content 为 byte[]，修正为 UTF8 解码后确认。未打印清单正文或读取凭证，不等于浏览器解码已验证。
- 页面现按已知后端 reason 区分目录owner缺失、WVP未启用、接入配置不完整；只展示固定说明，未知上游正文不输出。启动脚本在owner为空时提醒管理目录不可用，保留旧绑定播放启动能力。
- Render/View 回归、修改前端文件 ESLint 和 PowerShell AST 语法检查通过。渲染回归验证owner恢复提示、disabled播放不误报owner以及未知错误正文不展示。未重复生产打包（本轮未改导入/构建配置，已执行组件编译及渲染）。
- 现场恢复：确认 sources 的 message；在本地配置保持 VIDEO_WVP_ENABLED=true，目录owner填写拥有该WVP目录的租户UUID，可从当前租户管理员 /api/auth/user 的 tenantId.id 核实；由用户重启原后端后刷新源列表。本轮没有读取/修改 .env.video.local、设置租户归属或恢复真实绑定。
