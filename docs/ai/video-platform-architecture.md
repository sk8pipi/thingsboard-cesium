# 视频平台架构与 AI 实施约束

> 状态：项目级权威架构文档  
> 最后更新：2026-10-07
> 适用范围：ThingsBoard、Vue、Cesium、WVP-GB28181-pro、ZLMediaKit、模拟摄像头、Video API、监控页面  
> 强制要求：任何 AI 在分析或修改视频、摄像头、ThingsBoard 摄像头身份、WVP、
> ZLMediaKit、Video API、Cesium 摄像头点位或本地视频环境之前，必须完整阅读本文档。
> 其他任务按 `docs/ai/architecture-index.md` 路由。

## 1. 文档目标

本文档用于统一项目中摄像头身份、视频接入、播放地址、状态同步、地图点位、监控缩略图、PTZ、录像回放和部署运维方案。

本文档同时解决以下历史问题：

- ThingsBoard 设备名称、Token、摄像头编号和视频流编号混用。
- 前端、ThingsBoard 属性、mock 数据和播放器同时生成播放地址。
- MediaMTX 的 `index.m3u8` 与 ZLMediaKit 的 `hls.m3u8` 混用。
- `/live`、`/video-stream`、`localhost:8888` 和 `127.0.0.1` 多套地址并存。
- 前端根据 RTSP/WebRTC 地址自行推导 HLS，导致 `stream not found`。
- 浏览器把 `/video-stream/...` 误判为 MediaMTX 流名称。
- 开发环境可以播放，但换电脑、换域名或部署 HTTPS 后失效。

本文档中的“必须”“禁止”“唯一”属于项目架构约束。除非用户明确改变架构，否则后续实现不得绕过。

## 2. 核心架构结论

项目采用以下核心方案：

- 摄像头在 ThingsBoard 中建模为 `Device`。
- ThingsBoard Device UUID 是项目内部唯一主键。
- `cameraCode` 是稳定的业务编号。
- Device Token 仅用于认证，绝不能作为设备身份或数据库关联键。
- 项目自己的 Video API 是前端访问视频能力的唯一业务入口。
- WVP-GB28181-pro 负责 GB28181 设备、通道、信令和视频平台管理。
- ZLMediaKit 负责实际拉流、转协议、HLS/WebRTC/RTSP、截图、录像和媒体状态。
- ThingsBoard 负责设备管理、位置、属性、遥测、告警、关系和 RPC。
- Cesium 点位绑定 ThingsBoard Device UUID，不保存权威播放地址。
- 运行时播放地址由 Video API 动态返回，不以 ThingsBoard 属性为正式数据源。
- 浏览器只使用同源 `/video-stream/...` 地址，不直接访问媒体服务器内网地址。

## 3. 当前已验证链路

当前本地验证环境已经运行以下链路：

```mermaid
flowchart LR
  FF["camera-simulator-local<br/>FFmpeg 测试画面"]
  MTX["mediamtx-local<br/>模拟 RTSP 接收端"]
  REG["virtual-camera-stream-registrar<br/>自动注册流代理"]
  ZLM["polaris-media<br/>ZLMediaKit"]
  WVP["polaris-wvp<br/>WVP-GB28181-pro"]
  PROXY["Vite /video-stream<br/>生产环境对应 Nginx"]
  UI["Vue + Cesium<br/>hls.js"]

  FF -->|"RTSP: virtual-oilwell-cam-001"| MTX
  REG -->|"addStreamProxy"| ZLM
  MTX -->|"RTSP 拉流源"| ZLM
  WVP <-->|"媒体节点管理与 Hook"| ZLM
  ZLM -->|"HLS"| PROXY
  PROXY --> UI
```

设备状态链路：

```mermaid
flowchart LR
  STATUS["camera-status-publisher-local"]
  MQTT["mosquitto-local"]
  GW["tb-gateway-local"]
  TB["ThingsBoard"]
  MAP["Vue + Cesium"]

  STATUS -->|"camera/status"| MQTT
  MQTT --> GW
  GW -->|"设备属性与遥测"| TB
  TB -->|"REST + WebSocket"| MAP
```

当前本地验证结果：

- MediaMTX 成功接收 H264 + AAC。
- ZLMediaKit 成功输出 HLS、RTSP、RTMP、TS 和 fMP4。
- HLS 清单返回 HTTP 200，并包含 `#EXTM3U`。
- HLS MPEG-TS 分片返回 HTTP 200。
- MQTT 状态包含 `online=true`、`streamOnline=true`、`recording=true`、`videoLoss=false`。
- 前端可以通过 `/video-stream/live/virtual-oilwell-cam-001/hls.m3u8` 播放。

MediaMTX 只用于本地模拟 RTSP 源。真实 GB28181 或厂商摄像头接入后，不应让前端感知 MediaMTX。

## 4. 目标生产架构

```mermaid
flowchart TB
  USER["ThingsBoard 用户"]
  CESIUM["Vue + Cesium 监控前端"]
  TB["ThingsBoard<br/>设备、位置、遥测、告警、RPC"]
  API["项目 Video API<br/>权限、绑定、播放会话、截图、录像、PTZ"]
  BINDING["video_camera_binding<br/>项目数据库"]
  PROVIDER["VideoProvider"]
  WVP_PROVIDER["WvpVideoProvider"]
  VENDOR_PROVIDER["未来厂商/自有 Provider"]
  WVP["WVP-GB28181-pro"]
  ZLM["ZLMediaKit"]
  EDGE["Nginx /video-stream"]
  CAMERA["摄像头 / NVR / GB28181 设备"]

  USER --> CESIUM
  CESIUM <-->|"设备与实时状态"| TB
  CESIUM -->|"tbDeviceId + play/snapshot/PTZ"| API
  API --> BINDING
  API --> PROVIDER
  PROVIDER --> WVP_PROVIDER
  PROVIDER --> VENDOR_PROVIDER
  WVP_PROVIDER --> WVP
  VENDOR_PROVIDER --> CAMERA
  WVP <--> ZLM
  CAMERA --> WVP
  API -->|"返回同源播放描述"| CESIUM
  CESIUM -->|"HLS/WebRTC"| EDGE
  EDGE --> ZLM
  ZLM -->|"Hook 状态"| API
  API -->|"状态同步"| TB
```

## 5. 摄像头身份模型

### 5.1 身份层次

每个逻辑摄像头至少具有以下身份：

| 字段 | 示例 | 职责 | 可变性 |
| --- | --- | --- | --- |
| `tbDeviceId` | ThingsBoard UUID | 项目内部主键、API 路径、关系和权限 | 不可变 |
| `cameraCode` | `cam-oilwell-001` | 稳定业务编号 | 原则上不可变 |
| `deviceName` | `cam-oilwell-001` | ThingsBoard 名称、Gateway 子设备识别 | 尽量不可变 |
| `label` / `cameraName` | `1号油井东侧摄像头` | 页面展示 | 可变 |
| `videoBindingId` | 绑定记录 UUID | 视频系统映射 | 不可变 |
| `provider` | `wvp` | 视频提供方 | 可变 |
| `providerDeviceId` | GB28181 设备编号 | 外部平台设备 | 可变 |
| `providerChannelId` | GB28181 通道编号 | 外部平台通道 | 可变 |
| `mediaServerId` | `polaris` | 媒体节点 | 可变 |
| `streamApp` | `live` | ZLMediaKit app | 尽量稳定 |
| `streamId` | `virtual-oilwell-cam-001` | 媒体路由标识 | 尽量稳定 |
| `accessToken` | 随机密钥 | ThingsBoard 认证 | 可轮换，禁止作为身份 |

### 5.2 主键选择

项目 API、数据库外键、Cesium 点位绑定和权限判断必须使用 `tbDeviceId`。

如果需要可读业务编号，使用 `cameraCode`。新设备推荐：

```text
ThingsBoard Device Name = cameraCode
ThingsBoard Device Label = 中文展示名称
```

### 5.3 Token 规则

Device Token 只用于连接认证：

- Token 可以轮换，轮换不能改变摄像头身份。
- Token 不得出现在前端、播放 URL、遥测、日志和数据库业务外键中。
- 通过 ThingsBoard Gateway 接入的摄像头子设备通常不需要独立 Token。
- 当前 Gateway 使用 Gateway Token，子设备通过 `cameraCode` 或 `cameraId` 区分。
- 后续 Gateway mapping 应统一以 `cameraCode` 作为 `deviceNameExpression`。

### 5.4 逻辑监控点

ThingsBoard Camera Device 表示“逻辑监控点”，不强制代表一台永不更换的物理硬件。

摄像头损坏并更换硬件时，如果监控位置和业务含义不变：

- 保留同一个 `tbDeviceId` 和 `cameraCode`。
- 更新厂商设备编号、通道编号和视频绑定。
- 保留历史遥测、告警、Cesium 点位和业务关系。

### 5.5 NVR 多通道

一个 NVR/GB28181 设备可以包含多个通道。项目中：

- NVR 或 GB28181 上级设备可建模为 Asset、Gateway 或独立 Device。
- 每个可独立显示、告警和播放的摄像头通道对应一个 ThingsBoard Camera Device。
- `providerDeviceId + providerChannelId` 唯一定位外部通道。

## 6. 数据归属与唯一数据源

### 6.1 ThingsBoard

ThingsBoard 是以下数据的正式数据源：

- Device UUID、名称、Label、Device Profile。
- 客户分配、租户权限和设备关系。
- 摄像头型号、位置、区域和能力属性。
- 在线、流状态、码率、帧率、告警、运动侦测等遥测。
- RPC 控制入口和历史遥测。

推荐静态属性：

```text
cameraCode
cameraName
cameraModel
videoBindingId
supportsLive
supportsPlayback
supportsPtz
supportsZoom
supportsPreset
supportsAudio
longitude
latitude
height
siteId
areaId
```

推荐遥测：

```text
online
streamOnline
videoLoss
recording
motionDetected
alarm
tamperAlarm
fps
bitrate
delayMs
readerCount
lastHeartbeatTs
```

### 6.2 项目数据库

项目数据库中的 `video_camera_binding` 是视频平台映射的正式数据源。

建议字段：

```text
id
tenant_id
tb_device_id
camera_code
provider
provider_device_id
provider_channel_id
media_server_id
stream_app
stream_id
main_stream_id
sub_stream_id
preferred_protocol
enabled
created_time
updated_time
```

关键约束：

- `tb_device_id` 唯一。
- `tenant_id + camera_code` 唯一。
- `provider + provider_device_id + provider_channel_id` 在有效记录中唯一。
- 禁止存储 WVP 密码、摄像头 RTSP 密码和 ZLMediaKit Secret 明文。

### 6.3 Video API

Video API 是运行时视频能力的唯一业务入口：

- 根据 `tbDeviceId` 查找绑定。
- 校验 ThingsBoard JWT、租户、客户和设备权限。
- 选择 `VideoProvider`。
- 启动、复用或停止视频流。
- 返回播放描述。
- 提供截图、PTZ、录像和回放。
- 接收媒体 Hook 并同步 ThingsBoard 状态。

### 6.4 前端

前端只负责：

- 使用 `tbDeviceId` 渲染和选择摄像头。
- 从 ThingsBoard 获取设备、点位、遥测和告警。
- 在用户点击时调用 Video API。
- 使用 Video API 返回的 URL 播放。
- 不推导、不拼接、不修复厂商播放地址。

## 7. 播放地址架构

### 7.1 核心决定

运行时播放地址不再作为 ThingsBoard 设备属性的正式数据源。

以下旧属性可以在迁移期间保留，但最终前端不得依赖：

```text
hlsUrl
streamUrl
streamUrlMain
webRtcUrl
rtspUrl
monitorPageUrl
```

ThingsBoard 可以保留 `streamApp`、`streamId` 或 `videoBindingId` 等稳定标识，但完整播放 URL 必须由 Video API 动态返回。

### 7.2 唯一前端 HLS 格式

当前阶段唯一合法的前端 HLS 地址格式：

```text
/video-stream/{app}/{streamId}/hls.m3u8
```

当前模拟摄像头：

```text
/video-stream/live/virtual-oilwell-cam-001/hls.m3u8
```

### 7.3 地址分层

诊断地址，只允许服务器本机使用：

```text
http://127.0.0.1/live/{streamId}/hls.m3u8
```

开发环境浏览器地址：

```text
https://localhost:5173/video-stream/{app}/{streamId}/hls.m3u8
```

生产环境浏览器地址：

```text
https://项目域名/video-stream/{app}/{streamId}/hls.m3u8
```

开发环境由 Vite 代理，生产环境由 Nginx 代理。前端业务代码始终只保存和使用相对同源地址。

### 7.4 禁止的地址

前端、ThingsBoard 权威属性和 Video API 响应中禁止出现：

```text
http://localhost:8888/...
http://127.0.0.1/...
/live/...
.../index.m3u8
rtsp://用户名:密码@...
```

例外：

- `127.0.0.1` 可用于服务器本机健康检查。
- RTSP 地址可存在于受保护的后端配置或加密凭证存储。
- MediaMTX 的 8888/8889 只允许本地模拟链路内部调试。

### 7.5 前端播放器约束

前端播放器必须把 Video API 返回的 `url` 直接交给 `hls.js`：

```text
hls.loadSource(playResponse.url)
```

前端禁止：

- 从 RTSP 推导 HLS。
- 从 WebRTC 推导 HLS。
- 根据端口判断媒体服务器类型。
- 自动添加 `/live`。
- 根据第一个路径段猜测 `streamId`。
- 自动创建 `localhost:8888` 预览页。
- 将 `hls.m3u8` 替换成 `index.m3u8`。
- 对标准 HLS 相对分片进行不必要的文本重写。

允许的轻量处理：

- 验证 URL 是同源相对地址。
- 验证 URL 前缀属于 `/video-stream/`。
- 对非法 URL 明确报错，不进行“智能修复”。

### 7.6 `cookieCheck`

历史上的 `cookieCheck=1` 来自 MediaMTX 内置预览页面或浏览器探测逻辑，不属于项目播放协议。

当前 Vite `/video-stream` 代理会移除该参数作为兼容保护，但目标架构不依赖此修复。去除旧 MediaMTX iframe 后，正常 HLS 请求不应产生该参数。

## 8. Video API 设计

### 8.1 当前状态

项目已经存在 Video API 第一版和 `VideoProvider` / `WvpVideoProvider` 抽象。

当前代码属于第一阶段，后续必须逐步改为以 `tbDeviceId` 为主键。不得让前端直接保存 WVP 用户名、密码、Session 或 ZLMediaKit Secret。

### 8.2 目标接口

```text
GET    /api/video/cameras
GET    /api/video/cameras/{tbDeviceId}
POST   /api/video/cameras/{tbDeviceId}/play
POST   /api/video/cameras/{tbDeviceId}/stop
GET    /api/video/cameras/{tbDeviceId}/status
GET    /api/video/cameras/{tbDeviceId}/snapshot
POST   /api/video/cameras/{tbDeviceId}/ptz
GET    /api/video/cameras/{tbDeviceId}/recordings
POST   /api/video/cameras/{tbDeviceId}/recordings/play
```

### 8.3 播放请求

```json
{
  "protocol": "hls",
  "streamProfile": "main"
}
```

### 8.4 播放响应

```json
{
  "tbDeviceId": "ThingsBoard Device UUID",
  "cameraCode": "cam-oilwell-001",
  "sessionId": "短期播放会话 ID",
  "status": "ready",
  "protocol": "hls",
  "url": "/video-stream/live/virtual-oilwell-cam-001/hls.m3u8",
  "alternates": {
    "webrtc": "",
    "flv": ""
  },
  "expiresAt": 1785200000000
}
```

### 8.5 播放处理

```mermaid
sequenceDiagram
  participant UI as Vue/Cesium
  participant API as Video API
  participant DB as video_camera_binding
  participant P as VideoProvider
  participant ZLM as ZLMediaKit

  UI->>API: POST /cameras/{tbDeviceId}/play
  API->>API: 校验 ThingsBoard JWT 与设备权限
  API->>DB: 根据 tbDeviceId 查询绑定
  API->>P: ensureStream(binding)
  P->>ZLM: 查询或启动流
  ZLM-->>P: app + streamId + 状态
  P-->>API: provider playback descriptor
  API-->>UI: 同源播放 URL + sessionId
  UI->>ZLM: 通过 /video-stream 请求 HLS
```

### 8.6 Provider 扩展

所有视频来源必须实现统一 Provider 边界，例如：

```text
WvpVideoProvider
HikvisionVideoProvider
DahuaVideoProvider
EzvizVideoProvider
CustomVideoProvider
```

Provider 负责厂商差异，前端和 Cesium 不允许出现厂商 API 判断。

## 9. Cesium 点位与监控播放

Cesium 摄像头点位必须绑定：

```text
tbDeviceId
```

推荐点位运行时结构：

```json
{
  "pointId": "cesium-point-id",
  "tbDeviceId": "ThingsBoard Device UUID",
  "cameraCode": "cam-oilwell-001",
  "cameraName": "1号油井摄像头",
  "longitude": 114.0,
  "latitude": 30.0,
  "height": 20,
  "online": true,
  "streamOnline": true,
  "alarm": false
}
```

点位数据中不需要长期保存播放 URL。

播放流程：

1. 地图加载 ThingsBoard 设备、点位绑定和最新遥测。
2. 地图根据 `tbDeviceId` 更新点位状态。
3. 用户点击摄像头点位。
4. 前端调用 `/api/video/cameras/{tbDeviceId}/play`。
5. Video API 返回播放描述。
6. 弹窗将 `url` 交给 `hls.js`。
7. 弹窗关闭时按需要调用 `stop` 或释放观看会话。

Video API 暂时不可用时：

- Cesium 点位仍应显示。
- ThingsBoard 设备状态和告警仍应更新。
- 视频区域显示“视频服务暂不可用”。
- 不得把整个点位标记为不存在。

## 10. 流状态与 ThingsBoard 同步

### 10.1 当前过渡方案

当前容器化 `camera-status-publisher-local` 通过请求真实 HLS 清单判断：

```text
streamOnline
recording
videoLoss
```

这适合单个模拟摄像头验证，不是大规模生产最终方案。

### 10.2 目标方案

2026-10-07前端状态显示修正：设备心跳与媒体状态独立，缺失streamOnline表示未知；有效Video API播放会话不因旧遥测离线而被阻止或重建。监控详情角标使用当前播放器playing/pause/waiting事件显示视频播放中/暂停/缓冲，错误或绑定撤销优先；这些只表示当前浏览器播放状态，不写回权威媒体遥测。流状态遥测更新不触发播放器初始化，UUID/URL/会话变化和绑定撤销仍终止旧播放器；媒体状态及截图面板继续由用户手动刷新。

生产环境应使用 ZLMediaKit Hook 和 Video API 维护流状态：

```mermaid
flowchart LR
  ZLM["ZLMediaKit Hook"]
  API["Video API 状态服务"]
  TB["ThingsBoard Telemetry"]
  UI["Cesium / 监控页面"]

  ZLM -->|"流注册、注销、无人观看、失败"| API
  API -->|"streamOnline / videoLoss / readerCount"| TB
  TB -->|"WebSocket"| UI
```

推荐处理的事件：

- 流注册成功。
- 流注销。
- 拉流失败。
- 无人观看。
- 播放人数变化。
- 录像开始和结束。
- 媒体服务器上线和离线。

## 11. 流生命周期

目标策略：


### 11.1 UUID 绑定实现记录

#### 2026-07-28

- Added the PostgreSQL `video_camera_binding` table to the clean-install schema,
  upgrade SQL, and an idempotent application-start initializer for existing local
  databases.
- Added tenant-scoped binding lookup, upsert, delete, and provider selection in
  the ThingsBoard application module.
- The canonical live-play route is now
  `POST /api/video/cameras/{tbDeviceId}/play`.
- `POST /api/video/devices/{tbDeviceId}/play` remains a temporary route alias.
- A non-UUID value in the canonical route is accepted only as a migration fallback:
  it must resolve through a tenant-owned `cameraCode` binding and still pass the
  ThingsBoard device READ permission check.
- Binding management routes are under
  `/api/video/devices/{tbDeviceId}/binding`; writes require `TENANT_ADMIN`.
- The playback response now exposes canonical `protocol` and `url` fields while
  retaining `hlsUrl`, `flvUrl`, and `webRtcUrl` for compatibility.
- Cesium camera runtime loading calls the Video API with the point's ThingsBoard
  Device UUID. Legacy ThingsBoard URL attributes are fallback-only during migration.
- Removed frontend RTSP/WebRTC-to-HLS derivation, localhost port rewriting, `/live`
  guessing, MediaMTX session propagation, and HLS playlist text rewriting.
- The local `sim-camera-001` ThingsBoard device UUID is bound to
  `live/virtual-oilwell-cam-001`; its browser URL remains
  `/video-stream/live/virtual-oilwell-cam-001/hls.m3u8`.
- 第一个观看者请求播放时启动或复用视频流。
- 有观看者时保持视频流。
- 最后一个观看者离开后延迟停止。
- 停止延迟用于避免频繁打开、关闭弹窗造成拉流抖动。
- 对必须常开的监控流支持 `alwaysOn` 策略。
- 媒体节点或源摄像头重启后自动恢复。

建议状态：

```text
offline
starting
ready
degraded
stopping
failed
```

## 12. 缩略图与多宫格监控

列表页禁止同时播放几十路 HLS 作为缩略图。

推荐：

```text
GET /api/video/cameras/{tbDeviceId}/snapshot
```

处理原则：

- ZLMediaKit 或 Provider 负责截图。
- Video API 缓存截图。
- 前端按可见区域懒加载。
- 图片按合理周期刷新。
- 用户点击缩略图后才创建真实播放会话。

监控页面后续支持：

- 2×2、3×3、4×4 多宫格。
- 区域、状态、告警筛选。
- 摄像头搜索和分组。
- 缩略图放大播放。
- 跳转 Cesium 点位。
- 流异常和设备离线标记。

## 13. PTZ、录像与回放

PTZ 调用统一走 Video API：

```text
POST /api/video/cameras/{tbDeviceId}/ptz
```

前端不直接调用 WVP、厂商 SDK 或 MQTT。

Provider 可将命令转换为：

- WVP/GB28181 PTZ。
- 厂商 API。
- ThingsBoard RPC。
- Gateway MQTT Topic。

录像和回放也必须通过 Video API 屏蔽 Provider 差异。

## 14. 安全约束

必须遵守：

- Video API 使用现有 ThingsBoard JWT 模型校验用户。
- 根据 Tenant、Customer 和 Device 权限限制视频访问。
- WVP 凭证只保存在后端环境变量或安全配置。
- ZLMediaKit Secret 不得返回浏览器。
- RTSP 用户名和密码不得出现在前端、ThingsBoard 遥测和普通日志。
- Device Token 不得作为摄像头主键。
- 生产 `/video-stream` 必须走 HTTPS 和反向代理。
- 生产环境应加入短期播放 Ticket 或 HTTP-only Cookie。
- 不建议把 ThingsBoard JWT 直接附加到每个 HLS 分片 URL。

## 15. 本地容器化验证环境

### 15.1 Compose 项目

`camera`：

- `mediamtx-local`
- `camera-simulator-local`

`tb-video-validation`：

- `polaris-media`
- `polaris-wvp`
- `polaris-nginx`
- `redis`
- `virtual-camera-stream-registrar`

`simulation-equipment-flow`：

- `mosquitto-local`
- `sensor-simulator-local`
- `camera-status-publisher-local`
- `tb-gateway-local`

三个 Compose 项目通过外部网络：

```text
video-iot-net
```

### 15.2 一键启动

```powershell
powershell -ExecutionPolicy Bypass -File E:\simulationEquipment\start-all.ps1
```

宿主机旧脚本只用于人工调试，不得和容器同时运行：

```text
E:\simulationEquipment\_runtime\run-ffmpeg.ps1
E:\simulationEquipment\virtual-devices\camera\send-camera-status.ps1
```

### 15.3 本地入口

```text
WVP:
http://127.0.0.1:18080

ZLMediaKit 本机诊断:
http://127.0.0.1/live/virtual-oilwell-cam-001/hls.m3u8

前端同源播放:
/video-stream/live/virtual-oilwell-cam-001/hls.m3u8
```

### 15.4 启动就绪检查（2026-10-03）

`manage-video-platform.ps1` 的 start/restart 在 Compose 启动后等待 WVP API 就绪，validate 同时检查后台 API 与首页。探测不携带凭证，受保护的 `/api/proxy/list?page=1&count=1` 应返回 JSON HTTP 401；首页200或容器Up不能代替后台检查。该检查仅证明API可达且要求认证，不代表WVP账号可登录、源目录非空或视频可播放。

Compose 已声明 WVP 依赖 Redis healthy；手动 docker start/restart 或容器自动恢复不保证执行 Compose 的依赖等待。Redis加载期间直接启动WVP可能发生RedisLoadingException，并留下容器Up、Java API未监听的状态。恢复时先确认Redis healthy，再重启WVP并验证API；不得因此自动重置凭证、删除卷或修改绑定。当前镜像直接运行Java，仓库内仅探测TCP的旧wvp-entrypoint.sh不在当前执行路径。

本次只加强现有脚本的就绪判定，无接口、权限、数据库或拓扑变更，无需迁移。回退脚本不影响已存设备/源/绑定，但会恢复只凭首页判定的盲点。验收覆盖未认证JSON401、连接拒绝、HTML200/401、404、重试和超时。

2026-10-07再次现场确认Docker自动恢复时WVP初始化因RedisLoadingException失败，容器Up并不意味着API可达。管理脚本start/restart的API等待失败后，仅当本Compose项目Redis健康状态为healthy时重启polaris-wvp一次并再次等待；成功路径不重启，Redis未就绪或Docker查询失败时不恢复，重试仍失败则明确退出。validate保持只读，不自动重启。该处理修复一键启动保留既有失败容器的问题，不改变依赖/凭证/网络/schema；Docker自身自动恢复仍需通过启动脚本完成健康检查，不能宣称仅启动Desktop就一定恢复API。回退管理脚本即可撤销单次恢复行为，数据不变。验收包括ready无操作、Redis健康保护、只重启WVP、一次重试截止及真实目录恢复。

### 15.5 本地三油田演示

用户批准使用独立 `oilfield-demo` Compose 管理设备模拟和两路带编号的 FFmpeg 片段，沿用已存在的油田 Gateway `oilfield-demo-gw-01` 及 MediaMTX、WVP、ZLMediaKit 和 Video API。二、三号油田分别使用 `live/oilfield-02-camera-01`、`live/oilfield-03-camera-01`。WVP 增量登记专用源，租户管理员通过既有监控管理 API 解码预览并仅为新增设备首次绑定。原流和绑定沿用现有配置。媒体状态继续由实际媒体服务维护，模拟器上报设备心跳和遥测。首次初始化从实际租户复制油田资产关系，普通启停只管理演示进程，不执行批量创建或使用租户管理员会话。验收和回退见油田演示目录。

## 16. 迁移计划

### 阶段 A：稳定当前链路

- 验证 Docker、媒体节点、模拟源和 ThingsBoard 后端重启恢复。
- 验证断流后 `streamOnline=false`、恢复后自动变为 `true`。
- 保证前端不再请求 `localhost:8888/video-stream/index.m3u8`。

### 阶段 B：统一身份

- 所有摄像头以 ThingsBoard Device UUID 作为项目主键。
- 确定 `cameraCode` 命名规范。
- Cesium 点位绑定 `tbDeviceId`。
- 建立 `video_camera_binding`。

### 阶段 C：完善 Video API

- 将 API 路径统一为 `{tbDeviceId}`。
- 完成绑定查询、权限、流启动、状态、停止和 Provider。
- 播放响应返回唯一同源 URL。

### 阶段 D：前端迁移

- Video API 播放地址优先。
- ThingsBoard 旧 URL 属性仅作为临时回退。
- 验证所有摄像头完成绑定后停止发布旧 URL 属性。
- 删除前端 RTSP/WebRTC 推导 HLS 和 MediaMTX 兼容逻辑。

### 阶段 E：缩略图与监控页

- 完成截图 API 和缓存。
- 完成多宫格监控。
- 增加搜索、区域、在线和告警筛选。

### 阶段 F：生产能力

- ZLMediaKit Hook 状态同步。
- 播放 Ticket。
- PTZ。
- 录像和回放。
- 多媒体节点、健康检查、日志和指标。

## 17. 验收标准

身份：

- 前端和后端业务 API 使用 `tbDeviceId`。
- Token 不参与身份关联。
- 改 Label 不影响播放和历史数据。

播放：

- 前端只请求 `/video-stream/...`。
- 项目正常运行时没有 `localhost:8888`、错误 `/live` 或 `index.m3u8` 请求。
- 开发和生产使用相同相对 URL 规则。
- HLS 清单和分片均能通过同源代理访问。

状态：

- 设备在线与视频流在线是两个独立状态。
- 源视频停止后 `videoLoss=true`。
- 源视频恢复后无需人工登录 WVP 操作。

地图：

- Video API 故障不影响 ThingsBoard 设备和 Cesium 点位显示。
- 点击点位时才请求播放会话。

扩展：

- 新 Provider 不需要修改 Cesium 和播放器核心逻辑。
- 新媒体节点不需要修改 ThingsBoard 设备属性中的播放 URL。

安全：

- 前端看不到 WVP 密码、ZLMediaKit Secret、RTSP 密码和 Device Token。
- 非授权用户不能通过 Video API 创建播放会话。

## 18. AI 修改约束

后续 AI 必须遵守：

1. 修改视频、摄像头、ThingsBoard 摄像头身份、Video API、Cesium 摄像头点位或
   视频基础设施代码前，完整阅读本文档；其他任务按架构索引路由。
2. 先检查当前工作树，保留用户已有修改。
3. 不得重新使用 Token 作为摄像头身份。
4. 不得把完整运行时播放 URL 重新设为 ThingsBoard 权威属性。
5. 不得在前端新增 RTSP/WebRTC 到 HLS 的自动推导。
6. 不得新增 `localhost:8888` 或基于 MediaMTX iframe 的默认播放逻辑。
7. 不得让前端直接调用带凭证的 WVP、ZLMediaKit 或厂商 API。
8. 播放、截图、PTZ、录像能力必须经过 Video API 和 Provider 边界。
9. 新增或改变身份字段、URL 规则、API 契约、网络拓扑时，必须同步更新本文档。
10. 任何迁移必须保留当前可播放链路，提供回退策略和验收步骤。

## 19. 当前已知过渡项

以下内容仍属于过渡状态，不应被后续 AI 误认为最终架构：

- ThingsBoard 当前仍可能存在 `hlsUrl`、`streamUrl`、`streamUrlMain`、`webRtcUrl` 和 `rtspUrl` 属性。
- 前端仍保留部分旧 `/live` 和 MediaMTX 兼容代码。
- 当前模拟摄像头状态使用 HLS 轮询，不是 ZLMediaKit Hook。
- 当前模拟摄像头的 `tbDeviceName` 为 `sim-camera-001`，`streamId` 为 `virtual-oilwell-cam-001`。
- Video API 第一版尚未全部切换为 ThingsBoard Device UUID。
- 本地环境仍使用 MediaMTX 作为模拟 RTSP 源，真实生产摄像头不一定需要它。

后续改造必须按本文档的迁移计划逐步消除这些过渡项。

## 20. 决策记录

### 2026-07-28

- 选择 WVP-GB28181-pro + ZLMediaKit 作为主视频方案。
- 摄像头作为 ThingsBoard Device 管理。
- 选择 ThingsBoard Device UUID 作为项目内部主键。
- Device Token 只用于认证。
- 选择项目数据库 `video_camera_binding` 管理视频映射。
- 运行时播放 URL 由 Video API 动态生成。
- ThingsBoard 不再作为完整播放 URL 的最终正式数据源。
- 前端唯一 HLS 路径采用 `/video-stream/{app}/{streamId}/hls.m3u8`。
- Cesium 点位绑定 `tbDeviceId`，点击时调用 Video API 播放。
- 当前模拟摄像头、状态发布器和流注册器完成容器化。

### 2026-08-07

- AI 必读文档改为由 `docs/ai/architecture-index.md` 按任务范围路由，避免非视频任务
  重复加载整份视频架构文档。
- 所有涉及视频、摄像头身份、Video API、Cesium 摄像头点位、WVP、ZLMediaKit 和
  本地视频环境的任务仍必须完整阅读本文档。
- 本次调整只改变 AI 协作治理和上下文加载范围，不改变任何运行时架构、数据模型、
  API 契约、迁移路径或兼容行为，因此不需要代码或数据迁移。

## 21. Video API 第二阶段实施记录

### 2026-07-29

当前已经完成以 ThingsBoard Device UUID 为主键的视频核心 API：

```text
GET    /api/video/cameras
GET    /api/video/cameras/{tbDeviceId}
GET    /api/video/cameras/{tbDeviceId}/status
POST   /api/video/cameras/{tbDeviceId}/play
POST   /api/video/cameras/{tbDeviceId}/stop
GET    /api/video/cameras/{tbDeviceId}/snapshot
GET    /api/video/devices/{tbDeviceId}/binding
PUT    /api/video/devices/{tbDeviceId}/binding
DELETE /api/video/devices/{tbDeviceId}/binding
```

实现约束：

- 所有单摄像头接口均校验 ThingsBoard JWT、租户/客户和 Device READ 权限。
- `GET /api/video/cameras` 同时支持 `TENANT_ADMIN` 和 `CUSTOMER_USER`，客户用户只返回有权读取的设备。
- `play` 接受可选的 `protocol` 和 `streamProfile`；当前只支持 `hls + main`，省略请求体时使用相同默认值。
- `play` 返回 `sessionId`、`status`、`activeSessions`、`expiresAt` 和唯一同源 `url`。
- 播放会话由当前 ThingsBoard 用户拥有，默认有效期为 900 秒。
- 同一摄像头的多个用户会话共享 Provider 流，不按浏览器会话重复创建底层流。
- `stop` 可以释放指定 `sessionId`，省略 ID 时释放当前用户在该摄像头上的全部会话。
- 最后一个会话释放后默认延迟 20 秒调用 Provider 停流，避免频繁开关造成拉流抖动。
- `force=true` 会清除全部会话并立即停流，只允许 `TENANT_ADMIN`。
- 会话状态当前保存在 ThingsBoard 应用进程内；多节点部署前需要迁移到 Redis 或其他共享状态存储。

状态与截图：

- `status` 查询不启动流。
- WVP Provider 优先通过 ZLMediaKit `getMediaList` 查询真实媒体状态和 `readerCount`。
- 状态枚举为 `offline`、`starting`、`ready`、`degraded`、`stopping`、`failed`。
- Provider 状态查询失败时 API 返回 `degraded` 状态描述，不向前端暴露 WVP/ZLMediaKit 凭证。
- `snapshot` 通过 `VideoProvider` 调用 ZLMediaKit `getSnap`，ZLMediaKit Secret 只存在于后端。
- 截图按 ThingsBoard Device UUID 缓存，默认缓存 5 秒。
- 图片响应包含 `Content-Type`、私有缓存策略和 `X-Video-Captured-At`。

前端会话闭环：

- 摄像头运行时对象保存 `playbackSessionId`、`playbackExpiresAt`、`playbackStatus` 和协议。
- Cesium 摄像头弹窗关闭、切换摄像头或组件卸载时调用 `stop(sessionId)`。
- 旧摄像头异步 `play` 在页面切换后才返回时，立即释放该响应中的会话。
- 同一个会话的重复释放在前端统一去重；网络失败时由后端 TTL 最终清理。
- Video API 失败只影响视频区域，不删除 ThingsBoard 设备和 Cesium 点位。

兼容性：

- `POST /api/video/devices/{tbDeviceId}/play` 暂时保留为旧路由别名。
- 正式业务调用必须使用 `/api/video/cameras/{tbDeviceId}/play`。
- `hlsUrl`、`flvUrl` 和 `webRtcUrl` 暂时保留为响应兼容字段；新代码只使用 `protocol` 和 `url`。
- `cameraCode` 播放解析只作为迁移回退，新的 API 和页面必须传 ThingsBoard Device UUID。
- Cesium 遗留点位引用已删除 Device UUID 时，前端只可在当前用户权限过滤后的摄像头列表中按稳定身份做唯一迁移匹配，并将匹配到的当前 Device UUID 传给正式播放接口；禁止直接以 `cameraCode` 播放、模糊匹配、多结果自动选择或借迁移绕过权限。
- 遗留点位稳定 ID 可在去除明确的 `camera-`、`video-camera-` 或 `device-` 前缀后，与权限列表业务身份做精确唯一匹配；禁止包含匹配和模糊匹配。
- 迁移前必须先按原 UUID 查询 Device；当前用户能够读取原 Device 时必须保留原 UUID，禁止因为其他租户或其他 Device 存在同名绑定而自动重定向。
- 遗留点位身份字段也无法匹配时，仅在原 Device 对当前用户明确返回 403/404 且权限过滤后的列表只有一个视频 Device UUID 时，才可把该唯一 UUID 作为迁移结果；原 Device 仍可读取或列表不唯一时必须保留失败，禁止猜测。

后端环境变量：

```text
VIDEO_ZLM_ENABLED
VIDEO_ZLM_BASE_URL
VIDEO_ZLM_SECRET
VIDEO_ZLM_RTSP_BASE_URL
VIDEO_SESSION_TTL_SECONDS
VIDEO_SESSION_STOP_DELAY_SECONDS
VIDEO_SNAPSHOT_CACHE_SECONDS
```

## 22. Video API 调用文档

每个接口的权限、请求体、响应字段、PowerShell 示例、前端 TypeScript 示例、错误码和推荐生命周期详见：

```text
docs/api/video-api.md
```

后续新增 PTZ、录像、回放、Hook 或播放 Ticket 时，必须同时更新该调用文档和本架构文档。

## 23. 本地后端启动约定

本地视频验证环境的 ThingsBoard 后端必须通过
`scripts/start-thingsboard-video-local.ps1` 启动。脚本从仓库根目录下被
Git 忽略的 `.env.video.local` 加载 PostgreSQL、WVP 和 ZLMediaKit 配置。

- 可提交的 `.env.video.example` 只保留占位符，不保存密码或 Secret。
- WVP 和 ZLMediaKit 默认保持关闭；非视频环境不会被本地验证配置污染。
- 如果后端未加载 `VIDEO_WVP_ENABLED=true`，播放 API 应返回 `503`，不得由
  前端绕过 Video API 拼接媒体地址。
- `.env.video.local` 只用于当前开发机，不能提交，也不能下发到浏览器。

启动前共享模块必须使用 Maven `-am` 构建并安装工作区的上游依赖，再执行
application 的 `spring-boot:run`。仅选择 common/data 和 dao 而不构建
common/dao-api 会读取本地 Maven 旧接口包；新增接口方法时可能出现
`@Override` 编译失败（2026-10-02 已修复此启动脚本路径）。

## 24. PTZ、录像回放与 ZLMediaKit Hook 实施记录

#### 2026-07-30

统一 PTZ 已实现为：

```text
POST /api/video/cameras/{tbDeviceId}/ptz
```

- API 使用 ThingsBoard JWT，并校验 Device `RPC_CALL` 权限。
- 有 `providerDeviceId + providerChannelId` 的 WVP 绑定转换为 GB28181 PTZ。
- 没有 Provider 通道标识的模拟/网关摄像头回退为 ThingsBoard 单向 RPC。
- 前端仍然只使用统一命令，不判断 WVP、MQTT 或厂商类型。

录像与回放已实现：

```text
GET  /api/video/cameras/{tbDeviceId}/recordings
POST /api/video/cameras/{tbDeviceId}/recordings/play
POST /api/video/cameras/{tbDeviceId}/recordings/control
POST /api/video/cameras/{tbDeviceId}/recordings/stop
```

- 外部身份始终为 ThingsBoard Device UUID。
- Provider 内部设备、通道和回放流 ID 不成为前端主键。
- 回放地址仍由 Video API 生成同源 `/video-stream/{app}/{stream}/hls.m3u8`。
- 回放使用用户所有权和 TTL 会话；过期会话由后端释放 Provider 流。
- WVP 时间格式转换统一使用 `VIDEO_WVP_TIME_ZONE`。

ZLMediaKit Hook 接入点：

```text
POST /api/noauth/video/hooks/zlm/{event}
POST /api/noauth/video/hooks/zlm
```

- Hook 使用独立 `VIDEO_ZLM_HOOK_TOKEN`，不使用浏览器 JWT。
- 状态通过 `mediaServerId + app + stream` 解析绑定，再写回 ThingsBoard
  `streamOnline`、`videoLoss`、`readerCount`、`recording` 等遥测。
- 遥测写入同时保存历史、更新 latest 并发送 WebSocket 更新。
- WVP 已占用 ZLM Hook 时必须通过受信任转发器做扇出，不能破坏 WVP 原 Hook。
- Hook 事件是实时状态主通道；ZLM REST 状态查询继续作为按需诊断和降级路径。

新增 Provider 必须实现所需的 `VideoProvider` PTZ、录像查询、回放启动、
停止和控制方法；不支持的能力返回 `501`，不得在前端新增 Provider 分支。
#### 2026-08-09：端到端闭环

Hook 扇出采用现有 `polaris-nginx`，不新增长期运行服务：

- ZLMediaKit 和 WVP 自动配置中的 Hook 主机统一为 `polaris-nginx:18978`。
- Nginx 同步代理所有 Hook 到 `polaris-wvp:18978`，WVP 响应保持主响应。
- 仅将 `on_play`、`on_stream_changed`、`on_stream_none_reader` 和
  `on_record_mp4` 镜像给 ThingsBoard；镜像失败不影响 WVP。
- ThingsBoard Hook Token 仅通过请求头传递；查询参数 Token 被拒绝。
- 绑定解析严格匹配 `mediaServerId + app + stream`，不使用空节点通配其他节点。
- `mediaServerId` 对不依赖 ZLMediaKit Hook 的 Provider 保持可选；一旦启用 Hook
  状态同步则为条件必填，且必须与 Hook 载荷完全一致。本地部署固定使用
  `polaris`；缺失该字段的遗留绑定不会命中 Hook，迁移时需补齐。

录像回放会话和 WVP Client 的可靠性约束：

- 录像会话过期时先调用 Provider 停止，成功后才能从内存删除。
- 定时清理失败必须保留会话并在下一周期重试；同一会话的停止和控制串行化。
- WVP Client 使用可配置连接/读取超时，默认分别为 5 秒和 20 秒。
- WVP 登录重试后的网络错误统一映射为 `502`，不返回上游原始错误正文。

现有单摄像头前端闭环：

- 地图实际入口 `CameraMonitorPopup.vue` 通过 `CameraVideoOperations.vue`
  调用统一 Video API，不再直接发送 ThingsBoard 摄像头 RPC。
- 弹窗可执行媒体状态刷新、截图、PTZ、录像检索、回放、暂停/恢复、定位、
  倍速和停止。
- 关闭、切换设备或卸载时停止轮询、撤销截图 Blob URL，并分别释放直播和
  录像回放会话。
- 前端 UI 和普通日志不显示 RTSP 或完整播放 URL；遗留 URL 属性仅保留为待迁移
  数据模型，不是新 UI 的业务输入。

本轮不增加多监控集合、批量播放/状态 API 或持久化监控分组；这些能力必须在
独立任务中根据页面访问模式重新设计。

## 设备配置驱动大屏展示（2026-09-12）

用户批准按 ThingsBoard 设备配置 ID 统一地图图标和详情类型。模板可按配置指定数据/视频详情入口；默认仅精确 camera 配置使用视频入口，自定义配置可在点位样式面板指定。展示规则不会创建视频绑定或授予权限，视频身份和能力继续遵守本文的 tbDeviceId / Video API 边界。元数据、图片、迁移和回退以 docs/ai/map-device-profile-architecture.md 为准。

## 管理员抽屉视频绑定（2026-09-30）

用户批准并要求实施：设备列表保持现有布局；租户管理员打开系统 monitor 设备详情，在顶部“视频绑定”页签选择已有源、独立预览、确认画面、保存、更换或解绑。未验证保存必须显式确认；浏览器确认仅代表本次预览，不持久化为永久播放兼容保证。不实现缩略图、多宫格、原始 URL 接入、直接 GB28181 直播或批量迁移。

### 系统配置与地图

每租户系统 monitor 通过 `profileData.systemType=MONITOR` 持久化在原 JSON 列；不新增 schema。新租户在 default 创建后创建 monitor，旧租户在管理员读取配置目录时幂等创建。不替换普通 default，不迁移已有设备。系统角色只能后端赋予；配置固定名称、不能删除、不能设为 default，描述/图片/普通配置字段可编辑。旧客户端省略角色时服务端恢复该角色，明确更改角色拒绝。租户整体删除保留强制清理路径。

同名普通 monitor 不接管；配置目录仍可访问，`/api/deviceProfile/monitor-status` 和 Vue 配置列表明确提示名称冲突，管理员重命名普通配置再刷新。资格由设备实际配置 UUID 查到的系统角色决定，不能通过名称获取。地图运行时增加安全 `deviceProfileSystemType` 投影；新选点通过单配置 info 接口读角色。系统 monitor 默认视频入口，旧 camera 默认和模板显式 pointKind 保留。

### 视频源与授权

本阶段仅发现当前 WVP StreamProxy；WVP Provider 官方 `/api/proxy/list` 使用 page/count/query 分页搜索，`/one` 使用 app/stream 重新验证代理 ID。只返回代理 ID、名称、provider、app、stream、可选媒体节点、运行/占用状态；禁止序列化上游完整代理对象。mediaServerId 优先当前节点，再固定 relatesMediaServerId；离线未固定节点时允许未知，不伪造 polaris。不把 StreamProxy 国标目录编码当成真实 PTZ/录像设备通道。

当前只有一套后端 WVP 配置。2026-10-02 用户明确批准暂时共享目录：所有通过 TENANT_ADMIN、Device WRITE 和系统 monitor 资格检查的租户管理员均可分页读取当前 WVP 的完整安全 StreamProxy 目录、预览未占用源并保存到本租户设备。在线、离线、占用记录均可见；不进行源租户分区。该决定替换原单 owner 约束，VIDEO_WVP_OWNER_TENANT_ID 不再使用，遗留环境值不影响行为。已有绑定读取、播放、解绑仍沿用设备权限；兼容 WVP PUT 仍要求 TENANT_ADMIN/Device WRITE、源存在和全局占用校验。预览释放只需 Device READ 和用户/设备会话所有权，配置变更后仍可释放。

共享目录是用户批准的临时开发策略：不同租户管理员可试播同一目录未占用源，先保存者会形成全局占用。不能把本策略当作源隔离的多租户生产方案；系统设置页面和按源分区授权暂缓，后续需独立设计。浏览器仅接收安全元数据，不获得源 RTSP URL、上游 Token 或凭证；不扩展直接 GB 通道或仅注册在 ZLM 的运行流。

### 保存、并发与会话

选择请求只带代理 ID/app/stream 和 expectedBindingId/expectedUpdatedTime；源节点由后端重新解析。业务 cameraCode 首次使用设备名称，后续保留已存稳定编号。video_camera_binding 仍是正式映射唯一来源，预览不创建绑定。新旧绑定写入共用 PostgreSQL 事务级 advisory 锁，事务中锁定所属租户设备行、检验版本和全局 provider/app/stream 占用；禁用记录仍保留源占用。更新版本为 max(当前时间,旧版本+1)，首次保存期望版本 0/id 空，已有保存/解绑要求版本与绑定 ID 同时匹配，防止删除重建 ABA。旧接口没有乐观版本契约，但保留原子占用校验。历史重复绑定不自动修改。绑定/解绑复用设备审计，仅记录安全动作和流标识。

运行时从设备键改为 provider/app/stream 源键：当前 WVP app/stream 唯一代理，节点元数据不能分裂同源生命周期。每个 lease 持有 tenant/device/user、LIVE 或 PREVIEW 和原绑定快照。直播 TTL 保持原配置，预览 TTL 最大 180 秒。最后一个观看者释放才延迟停流；Provider 起播与停流在源锁内串行。失败起播恢复停流计划，停流失败清理重试。换绑/解绑释放该设备 LIVE，不误释放其他设备/独立 PREVIEW；迟到 stop 根据 lease 原源释放，不依赖当前绑定存在。各设备起播与变更共用设备锁，起播锁内重读正式绑定。前端选源、切换页签/设备、关抽屉、卸载、到期都释放预览，迟到响应立即释放。

当前会话仍仅应用进程内保存，不支持多个 ThingsBoard 节点共享会话；数据库绑定写入保护可跨连接，但不代表播放器集群已支持。生产媒体 Ticket 仍是原架构后续项。

2026-10-03 解绑回归补充：源的运行状态与设备绑定占用独立。占用只计算设备仍存在且设备当前租户与绑定租户一致的映射；无效历史映射不再预留源，但不自动删除数据。真实设备的禁用绑定和其他租户绑定仍计入占用。管理页使用已有、按租户及 Device READ 过滤的摄像头目录补充可读占用设备编号/UUID，不披露不可读设备。

地图重新打开现存设备时按 UUID 请求当前 LIVE，不使用属性中的旧视频 URL；设备查询超时或服务错误不能触发按名称替换身份。原 403/404 历史点位迁移规则保留。已打开弹窗每10秒查询绑定状态，收到401/403/404/409或源 provider/app/stream 改变时销毁播放器、清除视频/截图并释放会话；临时上游故障不等同解绑。旧响应和旧 HLS 事件不能恢复已失效画面，只有新的设备/播放会话或重新打开才能恢复。轮询存在检测延迟，这不是媒体 Ticket：已复制的公共媒体地址仍不具备用户级撤销能力。

2026-10-04 用户批准将“媒体状态与截图”改为手动查询：打开不自动加载状态或截图，只有点击对应按钮才更新展示；状态显示实际“上次查询”时间。播放期间的10秒后台查询仅校验绑定有效性，不更新面板、截图或播放器，不占用手动按钮的加载状态。手动/后台请求分开防重与代次，关闭、切换或撤销使迟到结果失效。普通遥测更新不重建播放器。接口不变，无数据迁移；回退组件即可恢复原交互，但会重新出现自动刷新。验收应同时覆盖手动更新、后台静默、并发查询和解绑撤销。

新增本地002～020模拟批次采用独立编号的20秒720p25 H.264/AAC片段，各自FFmpeg进程循环推入独立RTSP路径；WVP正式StreamProxy目录登记与Gateway设备创建分别执行，不自动绑定。此优化减少8CPU主机持续实时编码负担，画面明确标注CLIP时间。心跳仅代表模拟设备发布进程在线，不冒充真实媒体状态；新增设备不设置URL、位置、PTZ或录像能力。启动、验收与停止回退见multi-camera-video-onboarding.md的本地批次章节。

2026-10-02 管理页修复：当前绑定试播使用既有 LIVE play/stop，不依赖目录 owner 或源元数据；候选源继续独立 PREVIEW。抽屉前端在最多180秒或关闭/切换时释放对应会话；LIVE 后端 TTL 仍使用原直播配置（默认900秒），停止请求失败时由该 TTL 兜底。25秒未加载首帧给出可见故障并释放，拒绝自动播放时提示手动播放。目录单条非法路由只过滤该条，保持安全校验与上游分页 total/hasNext；页内可用数量可能少于 pageSize。同 provider/app/stream 重新保存保留既有 PTZ/录像设备通道身份，换源才清空。解绑版本使用查询参数，快速切换设备的迟到响应不得覆盖新抽屉。

### 迁移、回退与验收

本次没有执行生产数据迁移、批量设备变更或共享服务重启。2026-10-02 共享目录调整无需配置目录 owner，也无需数据库迁移；删除 YAML/模板中的 owner 项和启动缺失提醒，旧本地环境文件不读取或修改，同名变量即使保留也被忽略。既有绑定/UUID/同源 URL 不改。WVP 仍须启用并可正常登录，列表只包含其已登记代理。解绑后抽屉清空搜索和页码并刷新目录，原源不因解绑删除。仍需检查旧同名配置、已有重复源占用及节点元数据。

仅回退共享目录调整会恢复单 owner 策略；平台维护者须核实旧部署归属，否则目录操作安全拒绝。回退不删除共享期间新增绑定、不批量改归属、不自动恢复秘密配置，必要的数据变更须另行批准。验收无 owner 的不同租户目录/预览/保存、普通用户拒绝、设备归属与 monitor 资格、在线/离线/占用显示、解绑搜索复位和重绑，以及源存在、全局占用、版本与凭证投影保护；服务连接失败不能伪装为空目录。

新增 JSON 字段可能无法被旧后端严格反序列化，因此回退旧后端之前须单独批准并执行移除 systemType 的数据兼容迁移（保留配置 UUID、设备和视频绑定），并以显式地图视频规则保持入口。不得直接宣称旧后端可安全编辑系统配置。撤销新代码不等于撤销已保存绑定，恢复旧映射须管理员单独确认。

验收覆盖标记防伪、无引用删除保护、同名冲突可恢复、租户失败关闭、安全源 DTO、源删除/重建 ID 校验、版本冲突/占用、失败保存不影响原绑定、预览与直播共享、切换迟到释放、失败停流重试、新 monitor 视频入口与显式模板优先。真实 PostgreSQL 并发、WVP 部署版本和 HLS 浏览器播放需现场验证，自动测试不能替代。
