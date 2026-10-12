# 规则链与设备接入实现对照

依据：仓库 ThingsBoard Java 4.3.0-RC、原生 Angular 4.3 与当前 Vue 代码。日期：2026-10-11。此表按可核对的流程记录，不能用行数推算 ThingsBoard 全功能迁移比例。

| 流程 | 本轮 Vue 行为 | 仍需环境验收 |
| --- | --- | --- |
| CORE/EDGE 规则链管理 | 类型切换、根链、边缘根模板、默认设备模板、自动/指定边缘分配 | Edge 模板同步和执行 |
| 导入/导出/克隆 | 单链清除身份后创建，批量原生 API，结果与部分失败提示 | 多链相互引用、跨租户导入、版本冲突 |
| 图数据往返 | metadata/version、节点版本/队列/扩展、连接标签保留；历史跨链转节点；循环/索引/入口校验 | 打开既有复杂链，移动/复制/取消/保存回读 |
| 配置与脚本 | 七个缺失节点结构化配置，AI 模型/资源/响应格式，已有节点完整配置展开，JS/TBEL 测试 | 所用节点逐类真实消息执行，TBEL 后端开关 |
| 调试事件 | 事件过滤、最新输入载入、迟到响应保护、输出标签使用提示及联动保存 | 开启调试后查看 IN/OUT/ERROR 与调用链 |
| 普通设备凭证 | Token、MQTT Basic、X.509、LwM2M；新建可连同凭证保存，类型切换和校验 | 各协议真实认证、重复凭证、并发修改 |
| 设备级传输 | SNMP V1/V2C/V3 安全参数，CoAP/LwM2M 毫秒功耗参数 | SNMP agent、LwM2M server/bootstrap 与实际硬件 |
| 接入引导 | 后端生成的 HTTP/MQTT/CoAP 等命令、网关 Compose；本次新遥测检查 | 实际域名/端口、TLS、客户端与设备时钟 |
| 设备预配 | Key/Secret 和 X.509 证书链、CN 正则、是否允许创建；显式生成密钥 | `/api/v1/provision`、MQTT `/provision`、实际证书链 |
| 认领与归属 | 客户认领，租户/客户解除认领，租户的 Edge 分配/解除和租户转移 | 密钥/有效期、权限负例、转移后关联数据 |
| 网关子设备 | 显式分页扫描可见设备，按 lastConnectedGateway 展示当前归属 | `v1/gateway/connect`、已有/新设备、网关切换 |
| 持久化 RPC | persistent/retries/expirationTime/additionalInfo，记录过滤/分页/详情/删除 | 离线队列、上线执行、超时/重试及删除 |
| OTA | 设备/配置固件与软件分配、继承/清除；修正包 DTO、下载及上传重试 | 固件/软件请求、校验和、分块下载及升级状态 |
| 摄像头边界 | MONITOR/历史 camera 屏蔽普通凭证/协议命令/直接设备 RPC | 视频绑定和 Video API 的既有回归 |

## 当前版本的具体契约修正

- 描述器读取使用 `/api/component/{clazz}`；默认链模板提交 JSON `{name}`；输出标签按字符串数组处理。
- 保存保留 metadata 乐观锁 version；已有节点保留 configurationVersion，由服务端执行升级。
- LwM2M 使用 client/bootstrap 对象；PSK Hex 密钥与 identity 校验。SNMP 安全字段放在 deviceData.transportConfiguration，不新增不存在的 SNMP 凭证类型。
- X.509 预配 PEM 写入 provisionDeviceSecret，certificateValue 只兼容旧界面草稿；已有预配密钥不自动轮换。
- 认领名称进行 URL 编码，无密钥也提交 `{}`；OTA 元信息使用扁平原生 DTO 和 usesUrl，下载保留 `/api` 前缀。

## 已知限制

- 网关子设备扫描读当前账号可见目录，不是数据库索引查询或一致性快照。Created 只表示创建来源，普通设备 active 不证明网关链路实时在线。
- 接入检查只查询新遥测，没有新增协议握手探测接口；不发遥测或设备时间偏差时需通过日志/实际数据进一步排查。
- 第三方节点可保存配置，不保证外部账号、网络、额度和服务权限已经可用。
- 全部浏览器交互、物理协议设备、云节点、Edge 和 OTA 真实运行待按 verification.md 执行；没有对全功能迁移给出未经核对的百分比。
