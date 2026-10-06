# Video API 中文调用文档

> 当前版本：直播、状态、截图、PTZ、录像回放、Hook 和摄像头绑定 API
> 身份主键：ThingsBoard Device UUID  
> 鉴权方式：ThingsBoard JWT  
> 浏览器播放协议：HLS  
> 最后更新：2026-10-02

## 1. API 的职责

Video API 是前端、Cesium 和后续监控页面访问视频能力的唯一业务入口。

调用方只需要提供 ThingsBoard Device UUID，不需要知道 WVP 账号、ZLMediaKit
Secret、摄像头 RTSP 密码或媒体服务器内部地址。

当前已经提供：

- 查询当前用户可访问的摄像头。
- 查询单个摄像头的视频绑定和流状态。
- 创建和释放直播观看会话。
- 获取缓存截图。
- 管理 ThingsBoard 摄像头与 WVP/ZLMediaKit 流的绑定。
- 统一 PTZ 控制。
- 录像检索、回放、暂停/恢复、定位、倍速和停止。
- 接收经过服务端令牌认证的 ZLMediaKit Hook。

当前暂未提供：

- 生产播放 Ticket。
- 多监控集合、批量播放或批量状态接口。

后续能力仍沿用相同的 `tbDeviceId + VideoProvider` 扩展方式。

## 2. 调用约定

### 2.1 基础地址

前端同源调用：

```text
/api/video
```

本地直接调用 ThingsBoard 后端：

```text
http://127.0.0.1:8080/api/video
```

如果本地后端端口不同，请替换 `8080`。

### 2.2 鉴权

除 HLS 分片地址外，所有 `/api/video/**` 接口都使用 ThingsBoard JWT：

```http
X-Authorization: Bearer <THINGSBOARD_JWT>
```

前端项目使用现有 `defHttp` 时会自动携带登录用户的 JWT，不需要手工拼接。

PowerShell 示例：

```powershell
$tbJwt = "<登录后获得的 JWT>"
$headers = @{
  "X-Authorization" = "Bearer $tbJwt"
}
```

### 2.3 摄像头主键

正式接口路径中的 `{tbDeviceId}` 必须是 ThingsBoard Device UUID，例如：

```text
4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4
```

不要使用：

- Device Token。
- ThingsBoard Device Name。
- Label。
- WVP 通道编号。
- ZLMediaKit `streamId`。

旧的 `cameraCode` 播放兼容入口只用于迁移，新代码禁止依赖。

Cesium 遗留点位如果仍保存已经删除的 Device UUID，可先调用当前用户权限过滤后的
`GET /api/video/cameras`，按稳定业务身份做唯一迁移匹配，再把匹配结果中的
`tbDeviceId` 传入正式接口。该流程不是 `cameraCode` 播放入口；无匹配或多匹配时
必须停止自动迁移，不能猜测目标设备。

遗留点位的稳定 ID 可以去除明确的 `camera-`、`video-camera-` 或 `device-` 前缀后，
与权限列表中的业务身份做精确唯一匹配；不得使用包含匹配或模糊匹配。

执行身份匹配前必须先按原 UUID 查询 Device。当前用户仍能读取原 Device 时必须
继续使用原 UUID，不能因为另一个 Device 存在相同名称或 `cameraCode` 而重定向。

如果遗留点位身份字段也已失效，只有在原 Device 对当前用户明确返回 HTTP 403/404、并且
`GET /api/video/cameras` 对当前用户只返回一个唯一 `tbDeviceId` 时，才允许迁移到
该 UUID。原 Device 仍可读取或列表包含多个 UUID 时不得使用此回退。

### 2.4 权限

| 用户类型 | 查询列表 | 查询/播放已授权设备 | 修改绑定 | 强制停止 |
| --- | --- | --- | --- | --- |
| `TENANT_ADMIN` | 是 | 是 | 是 | 是 |
| `CUSTOMER_USER` | 是，只返回有 READ 权限的设备 | 是 | 否 | 否 |

所有单摄像头接口都会复用 ThingsBoard Device `READ` 权限校验。

## 3. 接口总览

| 方法 | 路径 | 功能 |
| --- | --- | --- |
| `GET` | `/api/video/cameras` | 查询当前用户可访问的已绑定摄像头 |
| `GET` | `/api/video/cameras/{tbDeviceId}` | 查询摄像头绑定详情和当前状态 |
| `GET` | `/api/video/cameras/{tbDeviceId}/status` | 查询流状态，不启动流 |
| `POST` | `/api/video/cameras/{tbDeviceId}/play` | 创建播放会话并获得播放地址 |
| `POST` | `/api/video/cameras/{tbDeviceId}/stop` | 释放播放会话或强制停止 |
| `GET` | `/api/video/cameras/{tbDeviceId}/snapshot` | 获取短期缓存截图 |
| `POST` | `/api/video/cameras/{tbDeviceId}/ptz` | 统一 PTZ、变焦和预置位控制 |
| `GET` | `/api/video/cameras/{tbDeviceId}/recordings` | 按时间范围查询录像 |
| `POST` | `/api/video/cameras/{tbDeviceId}/recordings/play` | 创建录像回放会话 |
| `POST` | `/api/video/cameras/{tbDeviceId}/recordings/control` | 暂停、恢复、定位或调整倍速 |
| `POST` | `/api/video/cameras/{tbDeviceId}/recordings/stop` | 停止并释放录像回放会话 |
| `GET` | `/api/video/devices/{tbDeviceId}/binding` | 查询视频绑定 |
| `PUT` | `/api/video/devices/{tbDeviceId}/binding` | 创建或更新视频绑定 |
| `DELETE` | `/api/video/devices/{tbDeviceId}/binding` | 删除视频绑定 |

## 4. 查询摄像头列表

### 4.1 功能

返回当前用户有权读取、并且已经存在 `video_camera_binding` 的摄像头。

该接口不会创建播放会话。后续监控页面可以先调用列表接口，再对可见卡片调用
截图接口；用户真正打开视频时才调用 `play`。

### 4.2 请求

```http
GET /api/video/cameras
```

```powershell
Invoke-RestMethod `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/cameras" `
  -Headers $headers
```

### 4.3 响应示例

```json
[
  {
    "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
    "cameraCode": "sim-camera-001",
    "name": "sim-camera-001",
    "provider": "WVP_STREAM_PROXY",
    "sourceType": "WVP_STREAM_PROXY",
    "app": "live",
    "stream": "virtual-oilwell-cam-001",
    "enabled": true,
    "online": true,
    "hlsUrl": "/video-stream/live/virtual-oilwell-cam-001/hls.m3u8",
    "flvUrl": "/video-stream/live/virtual-oilwell-cam-001.live.flv"
  }
]
```

兼容字段 `hlsUrl` 和 `flvUrl` 不应作为正式播放入口。正式播放必须调用
`POST .../play` 并使用该响应中的 `url`。

## 5. 查询摄像头详情

### 5.1 功能

返回一条视频绑定及当前 Provider 状态。该接口不会启动流。

### 5.2 请求

```http
GET /api/video/cameras/{tbDeviceId}
```

```powershell
$tbDeviceId = "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4"
Invoke-RestMethod `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId" `
  -Headers $headers
```

### 5.3 响应示例

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "providerDeviceId": null,
  "providerChannelId": null,
  "mediaServerId": "polaris",
  "app": "live",
  "stream": "virtual-oilwell-cam-001",
  "preferredProtocol": "hls",
  "enabled": true,
  "status": {
    "status": "ready",
    "online": true,
    "readerCount": 1,
    "activeSessions": 1,
    "updatedAt": 1785290000000
  }
}
```

## 6. 查询流状态

### 6.1 功能

直接查询 Provider/ZLMediaKit 中的媒体状态，不调用 WVP 启动接口。

适合：

- 单个摄像头状态刷新。
- 播放故障诊断。
- 管理页面验证绑定。

不要用它代替 ThingsBoard 遥测的大规模实时订阅。生产状态同步完成后，页面列表
状态应主要来自 ThingsBoard WebSocket。

### 6.2 请求

```http
GET /api/video/cameras/{tbDeviceId}/status
```

```powershell
Invoke-RestMethod `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/status" `
  -Headers $headers
```

### 6.3 响应示例

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "app": "live",
  "stream": "virtual-oilwell-cam-001",
  "status": "ready",
  "online": true,
  "readerCount": 1,
  "activeSessions": 1,
  "message": null,
  "updatedAt": 1785290000000,
  "scheduledStopAt": null
}
```

字段说明：

| 字段 | 说明 |
| --- | --- |
| `online` | Provider 是否确认流在线 |
| `readerCount` | ZLMediaKit 观察到的媒体读取者数量 |
| `activeSessions` | Video API 当前有效播放会话数量 |
| `scheduledStopAt` | 最后一个会话释放后的计划停止时间 |
| `message` | 降级或失败原因 |

`readerCount` 和 `activeSessions` 不是同一个概念。一个浏览器会话可能产生多个
媒体请求，媒体服务器读取者也可能来自 Video API 之外。

状态值：

| 状态 | 含义 |
| --- | --- |
| `offline` | 流未运行 |
| `starting` | 正在启动 |
| `ready` | 流可正常播放 |
| `degraded` | API 可响应，但 Provider 未确认流完全就绪 |
| `stopping` | 最后会话已释放，正在等待延迟停止或执行停止 |
| `failed` | Provider 操作失败 |

## 7. 创建播放会话

### 7.1 功能

校验 ThingsBoard 设备权限，查找绑定，选择 Provider，启动或复用流，并创建一个
属于当前用户的短期播放会话。

### 7.2 请求

```http
POST /api/video/cameras/{tbDeviceId}/play
Content-Type: application/json
```

```json
{
  "protocol": "hls",
  "streamProfile": "main"
}
```

当前支持：

- `protocol`: `hls`
- `streamProfile`: `main`

请求体可以省略，默认值仍然是 `hls + main`，以兼容现有调用。

```powershell
$playBody = @{
  protocol = "hls"
  streamProfile = "main"
} | ConvertTo-Json

$play = Invoke-RestMethod `
  -Method Post `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/play" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $playBody
```

### 7.3 响应示例

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "app": "live",
  "stream": "virtual-oilwell-cam-001",
  "online": true,
  "hlsUrl": "/video-stream/live/virtual-oilwell-cam-001/hls.m3u8",
  "protocol": "hls",
  "url": "/video-stream/live/virtual-oilwell-cam-001/hls.m3u8",
  "flvUrl": "/video-stream/live/virtual-oilwell-cam-001.live.flv",
  "webRtcUrl": "/video-stream/index/api/webrtc?app=live&stream=virtual-oilwell-cam-001&type=play",
  "sessionId": "e638c918-a50a-4d37-8e76-20f1bb01de31",
  "status": "ready",
  "activeSessions": 1,
  "expiresAt": 1785290900000,
  "alternates": {
    "webRtc": "/video-stream/index/api/webrtc?app=live&stream=virtual-oilwell-cam-001&type=play",
    "flv": "/video-stream/live/virtual-oilwell-cam-001.live.flv"
  }
}
```

调用方必须：

1. 保存 `tbDeviceId` 和 `sessionId`。
2. 把 `url` 原样交给 `hls.js`。
3. 关闭、切换摄像头或卸载播放器时调用 `stop`。

调用方禁止：

- 从 RTSP 或 WebRTC 地址推导 HLS。
- 将 `hls.m3u8` 修改成 `index.m3u8`。
- 自动补 `/live`。
- 把地址改成 `localhost:8888`。

## 8. 释放播放会话

### 8.1 释放指定会话

这是浏览器和普通业务页面应使用的方式。

```http
POST /api/video/cameras/{tbDeviceId}/stop
Content-Type: application/json
```

```json
{
  "sessionId": "e638c918-a50a-4d37-8e76-20f1bb01de31",
  "force": false
}
```

```powershell
$stopBody = @{
  sessionId = $play.sessionId
  force = $false
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/stop" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $stopBody
```

### 8.2 释放当前用户在该摄像头上的全部会话

省略请求体或不提供 `sessionId`：

```http
POST /api/video/cameras/{tbDeviceId}/stop
```

这不会释放其他用户的会话。

### 8.3 管理员强制停止

仅 `TENANT_ADMIN` 可以调用：

```json
{
  "force": true
}
```

它会清除该摄像头的全部 API 会话并立即调用 Provider 停流。普通用户调用返回
`403`。

### 8.4 响应示例

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "sessionId": "e638c918-a50a-4d37-8e76-20f1bb01de31",
  "status": "stopping",
  "activeSessions": 0,
  "scheduledStopAt": 1785290020000
}
```

默认行为：

- 会话有效期为 900 秒。
- 最后一个会话释放后延迟 20 秒停流。
- 延迟期间重新调用 `play` 会取消计划停止并复用流。
- 页面异常关闭未成功调用 `stop` 时，后端 TTL 会最终清理会话。

## 9. 获取截图

### 9.1 功能

通过 Provider 调用 ZLMediaKit 截图，并在 Video API 中短期缓存。适合缩略图、列表
预览和绑定验证。

截图接口返回图片二进制，不返回 JSON。

### 9.2 请求

```http
GET /api/video/cameras/{tbDeviceId}/snapshot
```

```powershell
Invoke-WebRequest `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/snapshot" `
  -Headers $headers `
  -OutFile ".\camera-snapshot.jpg"
```

重要响应头：

```text
Content-Type: image/jpeg
Cache-Control: private, max-age=5
X-Video-Captured-At: 1785290000000
```

前端调用：

```ts
import { getVideoSnapshot } from '/@/api/tb/video';

const blob = await getVideoSnapshot(tbDeviceId);
const objectUrl = URL.createObjectURL(blob);

// 图片不再使用时必须释放
URL.revokeObjectURL(objectUrl);
```

## 10. 查询视频绑定

### 10.1 功能

查询 ThingsBoard Device UUID 对应的视频 Provider 和媒体流标识。

### 10.2 请求

```http
GET /api/video/devices/{tbDeviceId}/binding
```

```powershell
Invoke-RestMethod `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/devices/$tbDeviceId/binding" `
  -Headers $headers
```

### 10.3 响应示例

```json
{
  "id": "b6e37ad5-c91f-4d85-9b7a-68cab7ae9f22",
  "tenantId": "tenant-uuid",
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "providerDeviceId": null,
  "providerChannelId": null,
  "mediaServerId": "polaris",
  "streamApp": "live",
  "streamId": "virtual-oilwell-cam-001",
  "preferredProtocol": "hls",
  "enabled": true,
  "createdTime": 1785280000000,
  "updatedTime": 1785280000000
}
```

## 11. 创建或更新视频绑定

### 11.1 权限

仅 `TENANT_ADMIN`。

### 11.2 请求

```http
PUT /api/video/devices/{tbDeviceId}/binding
Content-Type: application/json
```

```json
{
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "providerDeviceId": null,
  "providerChannelId": null,
  "mediaServerId": "polaris",
  "streamApp": "live",
  "streamId": "virtual-oilwell-cam-001",
  "preferredProtocol": "hls",
  "enabled": true
}
```

```powershell
$bindingBody = @{
  cameraCode = "sim-camera-001"
  provider = "WVP_STREAM_PROXY"
  mediaServerId = "polaris"
  streamApp = "live"
  streamId = "virtual-oilwell-cam-001"
  preferredProtocol = "hls"
  enabled = $true
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Put `
  -Uri "http://127.0.0.1:8080/api/video/devices/$tbDeviceId/binding" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $bindingBody
```

字段说明：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `cameraCode` | 是 | 稳定业务编号，同一租户唯一 |
| `provider` | 否 | 默认 `WVP_STREAM_PROXY` |
| `providerDeviceId` | 否 | GB28181/厂商设备编号 |
| `providerChannelId` | 否 | GB28181/厂商通道编号 |
| `mediaServerId` | 条件必填 | 不使用 ZLMediaKit Hook 时可省略；需要 Hook 状态同步时必须填写，并与 Hook 载荷中的媒体节点编号完全一致。本地部署使用 `polaris` |
| `streamApp` | 否 | 默认 `live` |
| `streamId` | 否 | 默认使用 `cameraCode` |
| `preferredProtocol` | 否 | 当前使用 `hls` |
| `enabled` | 否 | 默认 `true` |

绑定中禁止保存：

- WVP 密码。
- ZLMediaKit Secret。
- 摄像头 RTSP 用户名和密码。
- ThingsBoard Device Token。
- 完整的运行时播放 URL。

## 12. 删除视频绑定

### 12.1 权限

仅 `TENANT_ADMIN`。

### 12.2 请求

```http
DELETE /api/video/devices/{tbDeviceId}/binding
```

```powershell
Invoke-RestMethod `
  -Method Delete `
  -Uri "http://127.0.0.1:8080/api/video/devices/$tbDeviceId/binding" `
  -Headers $headers
```

成功返回：

```text
HTTP 200
```

删除绑定不会删除 ThingsBoard Device，也不会删除设备历史遥测和 Cesium 点位。

## 13. 错误响应

Video API 使用 ThingsBoard 标准错误结构：

```json
{
  "status": 404,
  "message": "No video binding exists for ThingsBoard device: ...",
  "errorCode": 32,
  "timestamp": 1785290000000
}
```

常见 HTTP 状态：

| 状态 | 含义 |
| --- | --- |
| `400` | UUID、`sessionId`、协议、码流档位或绑定参数非法 |
| `401` | JWT 缺失或失效 |
| `403` | 无 ThingsBoard Device 权限，或普通用户执行管理员操作 |
| `404` | ThingsBoard Device、视频绑定、播放会话或 WVP 代理不存在 |
| `409` | 视频绑定被禁用 |
| `502` | WVP 或 ZLMediaKit 请求失败 |
| `503` | 视频集成未启用或必要凭证未配置 |

前端遇到 Video API 错误时，应只在视频区域提示错误，不得删除 Cesium 点位，也
不得把 ThingsBoard 设备直接标记为不存在。

## 14. 前端 TypeScript 调用

封装位置：

```text
frontend/src/api/tb/video.ts
```

示例：

```ts
import {
  getVideoCameraStatus,
  getVideoSnapshot,
  startVideoPlayback,
  stopVideoPlayback,
} from '/@/api/tb/video';

const playback = await startVideoPlayback(tbDeviceId, {
  protocol: 'hls',
  streamProfile: 'main',
});

hls.loadSource(playback.url);

const status = await getVideoCameraStatus(tbDeviceId);
const snapshot = await getVideoSnapshot(tbDeviceId);

await stopVideoPlayback(tbDeviceId, {
  sessionId: playback.sessionId,
});
```

## 15. 推荐页面生命周期

```text
用户点击摄像头
  -> POST play
  -> 保存 tbDeviceId + sessionId
  -> 使用响应 url 播放
  -> 用户关闭 / 切换摄像头 / 组件卸载
  -> POST stop(sessionId)
```

并发和异常要求：

- 同一个页面重复点击时不要为同一次展示重复调用 `play`。
- 新摄像头加载前释放旧摄像头会话。
- 如果旧的异步 `play` 在切换后才返回，立即释放旧响应中的 `sessionId`。
- `stop` 失败时记录警告，依赖后端 TTL 最终清理。
- 不依赖浏览器关闭事件保证释放，浏览器关闭并不可靠。

## 16. 配置项

后端通过环境变量配置：

```text
VIDEO_WVP_ENABLED
VIDEO_WVP_BASE_URL
VIDEO_WVP_USERNAME
VIDEO_WVP_PASSWORD
VIDEO_WVP_CONNECT_TIMEOUT_MS
VIDEO_WVP_READ_TIMEOUT_MS
VIDEO_ZLM_ENABLED
VIDEO_ZLM_BASE_URL
VIDEO_ZLM_SECRET
VIDEO_ZLM_RTSP_BASE_URL
VIDEO_SESSION_TTL_SECONDS
VIDEO_SESSION_STOP_DELAY_SECONDS
VIDEO_SNAPSHOT_CACHE_SECONDS
VIDEO_PTZ_RPC_TIMEOUT_MS
VIDEO_RECORDING_SESSION_TTL_SECONDS
VIDEO_RECORDING_SESSION_CLEANUP_INTERVAL_MS
VIDEO_ZLM_HOOK_TOKEN
VIDEO_WVP_TIME_ZONE
```

凭证只能放在后端环境变量或安全配置中，不得通过任何 Video API 返回给浏览器。

### 16.1 Windows 本地启动

仓库提供了不包含密钥的模板和本地启动脚本：

```powershell
Copy-Item .env.video.example .env.video.local
# 只在被 Git 忽略的 .env.video.local 中填写本机密码和 Secret。
.\scripts\start-thingsboard-video-local.ps1
```

脚本会同时加载 PostgreSQL、WVP、ZLMediaKit 和播放会话配置，再从
`backend` 模块启动 ThingsBoard。`.env.video.local` 不得提交。

如果 `POST /api/video/cameras/{tbDeviceId}/play` 返回：

```text
503 WVP video integration is disabled
```

说明当前后端不是通过上述脚本启动，或者缺少
`VIDEO_WVP_ENABLED=true`。这与 ThingsBoard 设备在线状态、摄像头 UUID
绑定和 Docker 容器是否在线无关；加载环境变量并重启后端即可。

## 17. PTZ 统一 API

### 17.1 请求

```http
POST /api/video/cameras/{tbDeviceId}/ptz
Content-Type: application/json
X-Authorization: Bearer <THINGSBOARD_JWT>
```

```json
{
  "command": "ptz.up",
  "speed": 50,
  "durationMs": 500,
  "presetId": null
}
```

支持的 `command`：

- 方向：`ptz.up`、`ptz.down`、`ptz.left`、`ptz.right`、
  `ptz.up-left`、`ptz.up-right`、`ptz.down-left`、`ptz.down-right`、`ptz.stop`。
- 变焦：`zoom.in`、`zoom.out`。
- 预置位：`preset.call`、`preset.save`、`preset.delete`，必须提供
  `presetId`（1～255）。

`speed` 范围为 1～100，默认 50；`durationMs` 可选，范围为
100～10000。调用者必须拥有 ThingsBoard Device 的 `RPC_CALL` 权限。

```powershell
$ptzBody = @{
  command = "ptz.left"
  speed = 50
  durationMs = 500
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/ptz" `
  -Headers $headers `
  -ContentType "application/json" `
  -Body $ptzBody
```

### 17.2 路由规则与响应

绑定同时存在 `providerDeviceId` 和 `providerChannelId` 时，WVP Provider
把统一命令翻译为 GB28181 PTZ；否则通过 ThingsBoard 单向 RPC 发送同名
命令，供当前模拟摄像头或网关设备消费。

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "sim-camera-001",
  "provider": "WVP_STREAM_PROXY",
  "transport": "thingsboard-rpc",
  "command": "ptz.left",
  "accepted": true,
  "requestId": "6a9498cc-90f6-4c61-b769-b2a2881ab079",
  "requestedAt": 1785290000000
}
```

`accepted=true` 表示后端已接受并投递，不代表摄像头机械动作一定成功。
真实 GB28181 通道的 `transport` 为 `wvp-gb28181`。

## 18. 录像检索与回放 API

录像能力要求绑定配置真实的 `providerDeviceId` 和
`providerChannelId`。当前仅有直播流的 `sim-camera-001` 可以验证 PTZ RPC，
但不能伪造 WVP 设备录像。

### 18.1 检索录像

```http
GET /api/video/cameras/{tbDeviceId}/recordings?startTime=<epochMs>&endTime=<epochMs>
```

时间使用 Unix epoch 毫秒，查询范围最大 31 天。

```powershell
$startTime = [DateTimeOffset]::Now.AddHours(-6).ToUnixTimeMilliseconds()
$endTime = [DateTimeOffset]::Now.ToUnixTimeMilliseconds()
Invoke-RestMethod `
  -Method Get `
  -Uri "http://127.0.0.1:8080/api/video/cameras/$tbDeviceId/recordings?startTime=$startTime&endTime=$endTime" `
  -Headers $headers
```

响应只返回业务需要的元数据，不返回 Provider 内部下载地址或凭证：

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "cam-gb-001",
  "startTime": 1785268400000,
  "endTime": 1785290000000,
  "total": 1,
  "recordings": [
    {
      "recordingId": "provider-recording-id",
      "startTime": 1785286400000,
      "endTime": 1785290000000,
      "durationMs": 3600000,
      "fileSize": 104857600,
      "recordType": "time"
    }
  ]
}
```

### 18.2 创建回放会话

```http
POST /api/video/cameras/{tbDeviceId}/recordings/play
Content-Type: application/json
```

```json
{
  "startTime": 1785286400000,
  "endTime": 1785290000000,
  "protocol": "hls"
}
```

响应中的 `url` 是唯一应交给播放器的地址：

```json
{
  "tbDeviceId": "4d6f7eb0-5c25-11f1-86cb-01b6b6f1aba4",
  "cameraCode": "cam-gb-001",
  "provider": "WVP_STREAM_PROXY",
  "sessionId": "7936b4dc-f436-483c-a7b2-9e4b425ab45e",
  "app": "rtp",
  "stream": "playback-stream-id",
  "protocol": "hls",
  "url": "/video-stream/rtp/playback-stream-id/hls.m3u8",
  "online": true,
  "startTime": 1785286400000,
  "endTime": 1785290000000,
  "expiresAt": 1785290900000
}
```

### 18.3 控制回放

```http
POST /api/video/cameras/{tbDeviceId}/recordings/control
```

暂停或恢复：

```json
{"sessionId":"7936b4dc-f436-483c-a7b2-9e4b425ab45e","action":"pause"}
```

定位，单位为相对录像开始时间的秒数：

```json
{"sessionId":"7936b4dc-f436-483c-a7b2-9e4b425ab45e","action":"seek","positionSeconds":120}
```

倍速只允许 `0.25`、`0.5`、`1`、`2`、`4`、`8`：

```json
{"sessionId":"7936b4dc-f436-483c-a7b2-9e4b425ab45e","action":"speed","speed":2}
```

### 18.4 停止回放

```http
POST /api/video/cameras/{tbDeviceId}/recordings/stop
```

```json
{"sessionId":"7936b4dc-f436-483c-a7b2-9e4b425ab45e"}
```

回放会话默认 900 秒到期；过期后后端自动调用 Provider 停止接口。
普通用户只能操作自己的会话，`TENANT_ADMIN` 可以释放同租户设备上的会话。

## 19. ZLMediaKit Hook API

Hook 不使用 ThingsBoard JWT，而使用独立的 `VIDEO_ZLM_HOOK_TOKEN`。
未配置该变量时接口返回 `503`；Token 错误返回 `401`。

直接事件路由：

```http
POST /api/noauth/video/hooks/zlm/on_stream_changed
X-Video-Hook-Token: <VIDEO_ZLM_HOOK_TOKEN>
Content-Type: application/json
```

也支持受信任转发器统一转发：

```http
POST /api/noauth/video/hooks/zlm
X-Zlm-Hook-Event: on_stream_changed
X-Video-Hook-Token: <VIDEO_ZLM_HOOK_TOKEN>
```

如果 WVP 已独占 ZLMediaKit Hook 地址，必须使用受信任的 Nginx/Hook
转发器把原请求继续发给 WVP，同时镜像一份到上述统一转发入口；不要直接覆盖
WVP Hook 地址。当前本地部署使用 `polaris-nginx:18978` 作为 Hook 中继：

1. 所有 `/index/hook/**` 请求同步代理到 `polaris-wvp:18978`，WVP 的响应仍是
   ZLMediaKit 看到的主响应。
2. `on_play`、`on_stream_changed`、`on_stream_none_reader` 和
   `on_record_mp4` 额外镜像到 ThingsBoard。
3. ThingsBoard 镜像失败不改变 WVP 主响应。

Token 只能保存在 ZLMediaKit 或转发器的服务端配置中，只能通过
`X-Video-Hook-Token` 请求头传递；查询参数 Token 会返回 `401`。

当前处理的状态事件包括：

- `on_stream_changed`
- `on_stream_none_reader`
- `on_play`
- `on_record_start`、`on_record_stop`
- `on_record_mp4`、`on_record_ts`

Hook 根据 `mediaServerId + app + stream` 查找 `video_camera_binding`，写入：

该查找使用三个字段的精确匹配，不把空 `mediaServerId` 当作通配符。因此，接入
ZLMediaKit Hook 状态同步的绑定必须显式保存 `mediaServerId`，并与 ZLMediaKit
`general.mediaServerId`/Hook 载荷保持一致；本地部署值为 `polaris`。缺少该字段
的遗留绑定仍可使用与其 Provider 相符的直播能力，但不会命中 Hook 状态同步，需在
迁移时补齐。

```text
streamOnline
videoLoss
readerCount
recording
videoHookUpdatedAt
videoStreamStatus
lastRecordingAt
```

写入同时更新历史遥测、最新值和 ThingsBoard WebSocket。对于
`on_stream_none_reader`，响应固定包含 `{"code":0,"close":false}`，流是否关闭
仍由 Video API 会话策略决定。

## 20. 新增配置项

```text
VIDEO_PTZ_RPC_TIMEOUT_MS=10000
VIDEO_WVP_CONNECT_TIMEOUT_MS=5000
VIDEO_WVP_READ_TIMEOUT_MS=20000
VIDEO_RECORDING_SESSION_TTL_SECONDS=900
VIDEO_RECORDING_SESSION_CLEANUP_INTERVAL_MS=30000
VIDEO_ZLM_HOOK_TOKEN=<独立随机密钥>
VIDEO_WVP_TIME_ZONE=Asia/Shanghai
VIDEO_HOOK_THINGSBOARD_URL=http://host.docker.internal:8080
```

`VIDEO_ZLM_HOOK_TOKEN` 不得与 WVP 密码、ZLMediaKit Secret、ThingsBoard
JWT 或 Device Token 复用，也不得提交到 Git。WVP 连接/读取超时分别默认
5 秒和 20 秒；超时或重试失败统一映射为 502，不向调用方返回 WVP 原始错误正文。

## 21. 管理员设备抽屉绑定（2026-09-30）

以下设备接口只允许 TENANT_ADMIN，同时检查租户、Device WRITE 和系统 monitor 配置角色。普通同名配置无资格。预览释放例外：Device READ + 当前用户/设备拥有 PREVIEW lease，确保改配置/解绑后仍可清理。

| 方法 | 路径 | 请求/作用 |
| --- | --- | --- |
| GET | /api/video/devices/{deviceId}/video-management | 返回 `{binding:对象或null,source:安全源或null,message:可选}`，源故障不丢弃已存绑定 |
| GET | /api/video/devices/{deviceId}/sources | page 从0开始、pageSize 1～100（默认20）、textSearch最多255字；返回 `{data,total,hasNext}` |
| POST | /api/video/devices/{deviceId}/preview | `{sourceId,app,stream}`，返回现有 HLS 播放描述及独立 PREVIEW lease，不保存绑定 |
| POST | /api/video/devices/{deviceId}/preview/stop | `{sessionId}`，仅释放本人预览，幂等；不释放 LIVE |
| PUT | /api/video/devices/{deviceId}/video-management | 选择源并原子保存，见下文 |
| DELETE | /api/video/devices/{deviceId}/video-management | 查询参数 expectedBindingId 与 expectedUpdatedTime；原子解绑 |

安全候选源仅有 `sourceId,name,provider,app,stream,mediaServerId?,online,occupied,boundToCurrentDevice`；`online` 是上游 pulling 运行状态，不承诺画面/编码可用。占用不返回其他租户/设备标识。离线无固定节点时 mediaServerId 可以为空。只支持当前 WVP StreamProxy，不返回直接 GB 通道；不返回上游 URL/凭证。

保存请求：

```json
{"sourceId":7,"app":"live","stream":"gate-001","expectedUpdatedTime":0,"expectedBindingId":null}
```

已有绑定时两个 expected 字段必须使用上次 GET binding 的 id/updatedTime。后端重新验证源代理 ID 和 app/stream、解析节点、校验占用和版本；首次 cameraCode 取设备 name，后续保留已存编号。返回原 VideoCameraBinding。旧 PUT binding 保留兼容并校验源存在及占用，仍要求 TENANT_ADMIN 和 Device WRITE；旧接口无版本参数，不能代替新管理接口的并发保护。

2026-10-02 用户批准当前 WVP StreamProxy 目录暂时向租户管理员共享。`VIDEO_WVP_OWNER_TENANT_ID` 不再参与目录、预览、新管理保存或旧 WVP PUT 授权，不填写或保留旧值均不因此返回503/403。完整安全目录包含在线、离线和已占用记录，仍分页搜索；占用源可以看到但不能由另一个设备预览或再次绑定。设备租户/WRITE 权限、系统 monitor 资格及 TENANT_ADMIN 限制不变，普通客户用户不能管理配对。已有绑定播放仍沿用 Device READ；解绑不要求上游在线。新 monitor 创建和配置冲突状态可从 TENANT_ADMIN `GET /api/deviceProfile/monitor-status` 获取 `{state:"READY",deviceProfileId}` 或 `{state:"NAME_CONFLICT"}`，同名普通配置目录保持可编辑。新租户和旧租户管理员配置目录读取会幂等初始化。

共享目录意味着不同租户管理员可试播并绑定当前目录未占用源；本阶段没有源分区权限或系统设置页面。不包含直接 GB 通道或仅 ZLM 登记源。WVP 未启用/必要登录配置缺失仍为503，上游失败为502，无 Device 权限为403，源不存在为404，源版本/占用冲突为409。失败不得当作成功空目录。无需数据库迁移；已有绑定和响应字段保留。仅回退此调整会恢复旧 owner 检查，平台维护者须提前核实归属，未配置则拒绝目录；不自动清理已保存映射。解绑成功后前端重置搜索/分页并重新读取源目录。

预览最多180秒，前端实际播放加载画面后人工确认，离开/切源/卸载/到期均释放；迟到结果释放。管理变更会失效该设备 LIVE lease，保留独立 PREVIEW，多个观看者按源共享流。正式 `POST /cameras/{deviceId}/stop` 指定 sessionId 时根据原 lease 定位，即使绑定已经变更或删除仍可释放；不同用户/设备或 PREVIEW purpose 返回403，已释放/过期 lease 幂等返回离线。

2026-10-03 修复说明（接口字段不变）：`occupied` 仅来自其他真实设备的绑定，且绑定租户必须与该设备当前租户一致，不由 `online`、readerCount 或会话数量决定。失效历史映射不占用，真实禁用绑定及其他租户绑定继续占用。管理页只通过既有 `GET /api/video/cameras` 显示当前用户有权读取的占用设备编号/UUID，无法读取的设备不披露。

解绑后新 LIVE 请求返回404；服务会再次读取绑定，旧绑定快照也不能启动播放。地图已打开播放器每10秒轮询状态；401/403/404/409或返回的 provider/app/stream 与起播响应不符时，销毁播放器、清空媒体源、取消旧异步结果并释放 LIVE。2026-10-04起后台查询只做绑定校验，不刷新“媒体状态与截图”展示；普通502/网络故障保持面板原样，不推断解绑。用户手动点击“刷新状态”才更新面板与上次查询时间，手动失败才显示查询错误；截图仅由“刷新截图”触发。后台与手动请求独立防重和取消。重新绑定后需重新打开点位取得新会话；此行为受网络及轮询延迟影响，不等于公共媒体 URL 已实现 Ticket 撤销。

新增409原因：绑定版本变化、源被其他设备占用、代理删除/重建或设备不属于系统 monitor。刷新读取后由管理员重新选择，禁止自动覆盖。当前只支持单应用进程会话、单 WVP owner；共享多租户源分区/媒体 Ticket/真实 GB 直播是后续独立工作。

2026-10-02 修复约定：管理页“试播当前源”调用已有 `/cameras/{deviceId}/play`，释放对应 LIVE sessionId；不要求目录可读。“预览所选源”仍使用独立 PREVIEW 接口。抽屉前端限制两种试播最多180秒，不能交叉释放用途；LIVE 后端 TTL 沿用直播配置（默认900秒），PREVIEW 后端 TTL 最大180秒。同源重新保存保留已存 providerDeviceId/providerChannelId，换源才清空。目录过滤不能安全路由的单条源，保留上游 total/hasNext，实际页内源数量可能少于 pageSize。DELETE 的 expected 字段必须位于 URL 查询参数，不能放入请求体。
