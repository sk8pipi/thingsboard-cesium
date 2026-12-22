# 油田演示控制

先用现有流程启动 Docker Desktop 和 ThingsBoard，并完成目标租户的一次性初始化。之后双击 **oilfield-demo.cmd**，也可为它建立桌面快捷方式。点击「启动模拟」启动三个油田的遥测及新增两路视频，点击「停止模拟」停止本目录的油田容器。模型、设备、历史遥测、资产树、视频绑定及仪表盘由各自现有系统持久化。共享的视频平台和原有摄像头独立运行。首次初始化程序完成资产、设备及大屏配置后会写入当前 Windows 用户的初始化标记。界面「查看状态」可显示标记状态。仅为登记视频源启动 RTSP 时可执行 Media。

`control.ps1` 支持以下命令。

| Action | 用途 |
| --- | --- |
| Start | 检查现有服务，启动油田遥测和新增两路 RTSP |
| Stop | 停止油田模拟 Compose 服务 |
| Status | 查看油田容器和健康状态 |
| Media | 初始化时只启动视频基础设施与新增两路 RTSP |
| Credential | 为当前 Windows 用户更新本地 Gateway 凭据 |
| Panel | 显示本机控制窗口 |

## Gateway 与媒体配置

- 模拟器复用 `oilfield-demo-gw-01`，一次连接上报 57 台子设备。运行期间保留旧 Windows 模拟器使用的本机会话互斥锁。同一台电脑上先结束旧版模拟器，再切到容器方式。
- 默认使用本机 ThingsBoard HTTP 8080，以及从容器访问的 `host.docker.internal:1883`。如环境不同，可在启动进程前配置 `OILFIELD_TB_HTTP`、`OILFIELD_TB_MQTT_HOST` 和 `OILFIELD_TB_MQTT_PORT`。这两种访问方式必须指向同一 ThingsBoard 实例。
- 如果 Windows 当前用户已经保存过油田 Gateway 凭据，控制器会复用 DPAPI 凭据。否则首次启动弹出遮掩输入框。凭据由当前 Windows 用户的 DPAPI 保存，并通过 Docker 标准输入注入 Gateway 容器的内存文件系统，不进入镜像或 Compose 环境变量。凭据轮换时先停止模拟，执行 `control.ps1 -Action Credential`，输入新凭据后重新启动。
- 默认复用 `E:\simulationEquipment` 中已有的 MediaMTX 配置，可通过 `OILFIELD_SIMULATION_ROOT` 指定位置。视频只使用现有 `video-iot-net`。新增两路分别为 `oilfield-02-camera-01` 和 `oilfield-03-camera-01`，对应采油井 `PROD-02` 和 `PROD-03` 的监控设备。原油田视频保留原绑定与媒体源。
- 新视频为不同编号和色调的预编码 720p H.264 测试片段，FFmpeg 在运行时直接循环送入 MediaMTX。仓库中的两个片段可直接使用，需要重新生成时执行 `prepare-clips.ps1`。
- 摄像头心跳通过 Gateway 上报，媒体状态仍来自真实 Video API 与媒体平台。默认只提供直播，无音频、录像、PTZ。控制器检查 MQTT 确认和 RTSP 编码探测，首次配置后的验收还需使用授权客户会话逐路通过 Video API 验证 HLS 播放。

## 一次性配置与核对

在仓库根目录执行以下步骤。脚本使用本机租户管理员交互登录，同时支持由本机运维进程注入短期 `OILFIELD_TB_ADMIN_JWT`。原大屏标题默认为「油田」，存在重名时用 `--dashboard` 指定精确 UUID。

1. 执行 `python video-platform/oilfield-demo/provision.py plan`，读取原油田设备的上级资产。选择应复制的原油田根资产。若注水、采油是独立根，分别提供一次 `--source-root`。
2. 使用相同的根参数再次执行 `plan` 核对复制范围，再执行 `apply`。只追加四套模型引用、两套资产层级以及 38 台设备和相应关系。脚本拒绝覆盖同名对象和已有点位。
3. 用 `video-platform/oilfield-demo/register-sources.ps1` 启动两路源并只向 WVP 增量登记对应流。沿用本机视频验证环境、Gateway 批量工具镜像和媒体网络。
4. 用相同的根参数执行 `provision.py bind`。它从已有视频管理 API 精确查询两路源，先解码预览再保存绑定。默认从本机 Vite 的同源 `/video-stream` 验证画面，站点不同可指定 `--media-origin`。
5. 用实际客户账号验收播放。新增设备的安装位置和资产仪表盘在原大屏编辑器中配置。

停止演示只关闭本项目的模拟及推流进程。首轮配置部分成功后可重试，脚本按原实体 UUID 和场号识别已创建对象。需要撤下新增模型时，先处理所有已绑定的新点位，再通过大屏页面设置移除新增资源。
