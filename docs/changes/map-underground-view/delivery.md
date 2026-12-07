# 大屏场景配置和地下视图

- 任务编号：map-underground-view
- 当前状态：待人工提交
- 最后更新：2026-12-06

## 验收标准

管理员能从页面设置选择导入分组、核对资源、预览、保存和取消。客户按当前资产查看地下模型或示意井，回到地表恢复原镜头。有关联设备的模型受到保护，界面报告受影响设备数量。

## 工作包与文件所有权

主 Agent 负责模板配置、页面设置、客户大屏、绑定校验、测试和文档。实现 Agent 负责 CesiumMap、地下显示控制器和首版 WebGL2 测试。集成后由主 Agent 补充真实页面设置表单测试。用户批准本任务与原审计任务共用当前工作树并同时登记。原审计资料及其登记保留。

## 当前进度

已实现并完成定向验证。页面模板沿用原有 Dashboard 保存权限。离线测试包含真实浏览器和本地瓦片；真实账号和在线 ion 联调情况见 verification.md。配置示例可在“页面设置 → 地下视图”下载。

## 人工 Git 交付

建议单独提交本功能的前端、测试和设计记录。建议提交说明为 `feat(map): add configurable underground dashboard views`。旧审计文件另行处理。AI 未执行暂存、提交、推送、PR 或部署。
续作已交付原 Demo 底图预设、椭球地形、两井地表设备和斜井结构。导入文件和同源静态瓦片位于 frontend/public/oilfield-demo。实现 Agent 负责瓦片转换与几何产物，主 Agent 负责配置、视角、验收与文档。建议续作提交说明为 feat(map): add importable oilfield scene demo。

本轮续作提供地下亮度、独立透明度、套管拾取与负高保存，保持原镜头操作。建议单独提交 feat(map): enable underground device placement。

2026-12-07 修复油田地下网格扫掠复用输入坐标造成的深度失真。地下瓦片补齐储层示意和九个设备外壳，地下浏览显示两口井的轨迹。现有模型 ID、资源路径和地理定位框架继续使用。建议提交说明为 `fix(map): restore oilfield underground geometry`。

2026-12-07 增加通用的按资产仪表盘。租户管理员可编辑默认布局和资产专属布局，对油田样例可在空白布局生成默认概览、注水井和采油井仪表盘。客户用户从现有「按资产显示」入口切换点位及布局。建议人工提交说明为 `feat(map): switch dashboard layouts by asset`。
