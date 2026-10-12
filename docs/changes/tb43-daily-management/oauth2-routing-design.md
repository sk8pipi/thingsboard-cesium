# OAuth2 本地同源回调路由设计（已批准）

日期：2026-10-10。状态：用户回复“继续”确认，已实现开发代理；未修改后端设置或启动服务。批准记录见 decisions.md DEC-002。

## 问题和边界

当前 `frontend/vite.config.ts` 的 `/api` 转发改写 Host，没有 ThingsBoard `/oauth2/authorization/` 和 `/login/oauth2/code/` 路由。后端按实际域名查客户端，并使用 general.baseUrl 或请求 Host/协议构造最终跳转地址；因此 Vue 已实现的客户端、域名和 Token 接收界面不足以保证本地浏览器认证闭环。

`loginProcessingUrl` 是身份源回到 ThingsBoard 的路径，不能改成 Vue 页面。Vue 登录完成路径应经既有 `prevUri` 指向 Vue 的登录路由。

## 建议范围

- 仅调整 Vite 开发代理：将 OAuth2 公共客户端发现、授权入口和后端 IdP 回调路由同源转发至现有 localhost:8080。
- OAuth2 专用路由放在通用 `/api` 前面，保留原 Host，转发原协议信息；核对后端实际接受的 Forwarded 规则，再确定具体头部。
- 不改普通 API、WebSocket、视频代理、后端接口或数据库。不修改 general.baseUrl/域名/身份源密钥，不自动启用 OAuth2，不重启共享服务。
- 若当前后端 loginProcessingUrl 自定义为非默认路径，应明确验证并相应配置，不用宽泛 `/login` 代理覆盖 Vue 兼容登录页。
- 更新权威项目架构文档中开发路由说明和测试；任务登记扩展至 vite.config.ts、架构文档。

## RIO

- Risks：代理路由次序错误会误转普通 API；Host/协议信息错误会造成回调端口或 HTTPS 不符；后端 `prohibitDifferentUrl` 与域名/IdP 注册仍可能要求人工调整。
- Impact：只影响本地开发时上述认证路径的转发；没有生产部署、配置数据迁移或身份模型变化。
- Options：A，补上述开发代理并验证路由与配置保留；B，保留现状，使用已有生产同源反向代理，外部 OAuth2 联调单独完成。

## 回退和验收

恢复开发代理变更即可回退；用户通过页面保存的设置不自动回滚。验证专用路由优先级、Host/协议、回调路径、普通/视频路由不受影响，以及 Vue 在创建 Router 前清除 URL 中 Token。真实身份源回调仍需用户提供已配置的服务环境，不读取本地密钥文件。

## 确认来源

仓库 `AGENTS.md` 明确要求：“引入新的生产依赖、改变公共接口、数据库结构、权限模型、部署拓扑或架构决策前，必须完成架构设计和 RIO 分析，并取得用户确认。”本设计涉及现有开发路由边界，确认后才实施。
