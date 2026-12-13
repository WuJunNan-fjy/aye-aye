# 首轮视觉验收

本轮范围为应用外壳、主侧栏、Motion Icons、AI 角色与既有对话工作区中的状态展示。其他业务页只接受全局主题映射。

## 预览

在 `apps/aye-frontend` 运行 `pnpm dev` 后，打开 Vite 端口上的路径。

- `/chat?new=1` 对话和侧栏。
- `/motion-icons.html` 原始参考对照与 16 / 18 / 20 / 24 px 图标。需要对照时，在工作台选择用户提供的本地 HTML。
- `/ai-character.html` 角色的八个状态与明暗预览。

## 已实际验证

- Windows 上的浏览器运行真实 Vite renderer，连接隔离数据目录下的本地 Aye Server。检查了 1280、1440、1920 CSS 像素的工作区、观测导航及内容宽度。
- 使用键盘操作侧栏折叠与展开，点击观测与 Agent 追踪，切换终端和文件，打开设置并切换深色。在 1280 下实测两枚工作区图标为 17 px，文件工具栏无横向溢出。
- 在工作台载入实际 V7 HTML，识别到 15 个参考项，检查文件 SVG 的原版、优化版和实际渲染尺寸。点击重播后两个主题均进入播放，随后播放标志复位。
- 角色预览逐个切换所有状态，并检查静态开关与深色完成态。使用隔离的本地兼容模型夹具，真实前端经 Aye Server 发起回合、接收 SSE，在界面观察到「正在思考」到「已完成」及回复正文。该测试不需要真实主机或外部模型凭据。
- `pnpm run typecheck`、`pnpm run build`、`npm run build` 通过。生产 renderer 产物只包含正式入口。前端 Vite 仍有既有大 chunk 告警。仓库未提供独立 lint 脚本。
- Maven 离线测试通过，AI Core 226 个，Server 92 个。使用 Surefire `-DargLine` 将 JVM 临时目录指到仓库内，以适配当前 Windows 执行环境。

## 待验证

- Electron 在当前执行环境的安装目录 ACL 检查处报错。Windows AppContainer 无法读取本地 `node_modules/electron/dist`，renderer 启动前即退出。桌面拖拽、最大化、实际高 DPI、安装包启动和资源读取待验。当前结果为浏览器验收与桌面构建结果。
- 真实 SSH / SFTP 主机、外部模型服务、系统级减少动态效果偏好和安装包的高 DPI 验收未执行。

## 文件清单

以下前端路径相对 `apps/aye-frontend`。原有 Electron JAR 查找改动和两份旧文档的暂存删除不在本轮清单内。

| 内容 | 文件 |
| --- | --- |
| 壳与对话 | `src/components/layout/AppLayout.tsx`、`AppSidebar.tsx`、`src/components/chat/HostConnectBar.tsx`、`src/pages/ConversationPage.tsx`、`src/electron.d.ts`、`src/main.tsx` |
| 样式 | `src/styles/{tokens,sidebar,layout,primitives,shell,conversation,inputbar,message}.css` |
| 图标 | `src/components/motion-icons/{MotionIcon.tsx,v7Icons.tsx,motion-icons.css,v7-motion.css}` |
| 角色 | `src/components/ai-character/{AICharacter.tsx,characterState.ts,aora-tofu.ts,ai-character.css,LICENSE.aora-bot}` |
| 独立预览 | `motion-icons.html`、`ai-character.html`、`src/dev/{motionIcons,aiCharacter}.{tsx,css}` |
| 来源声明 | `src/pages/settings/SettingsAboutPage.tsx`、仓库根目录 `THIRD_PARTY_NOTICES.md`、`apps/aye-desktop/electron-builder.yml` |
| 文档 | `docs/ui-redesign/{AUDIT,DESIGN_SYSTEM,MOTION_ICONS,AI_CHARACTER,THIRD_PARTY_SOURCES,ACCEPTANCE}.md` |
