# aye-aye UI 重构审查

## 基线

- `main` 的基线提交为 `149597b`。开始时存在桌面主进程 JAR 路径调整，以及两份旧发布文档的暂存删除。
- Renderer 为 React 18、React Router 6、Vite 5、TypeScript 5.6，Zustand 管理会话和主机状态。Ant Design 5 负责表单、弹窗等控件，Lucide、现有 `FxNavIcon` 与少量内联 SVG 同时存在。
- Electron 44 以 preload 桥提供窗口控制、本地后端、文件和更新能力。HTTP 下用 BrowserRouter，打包 `file:` 下用 HashRouter。桌面默认宽 1280，最小 960 × 640。窗口控制需保持 `no-drag`。
- 主题偏好支持浅色、深色、跟随系统。`theme.css` 的历史色阶、`--dsw-*`、`--tm-*` 与 Ant Design token 并存。`layout.css` 和 `shell.css` 同时定义外壳细节，尺寸和动画时长还有大量局部字面量。全局已有减少动效保护，部分品牌及图标有持续或整图运动。
- 现有检查入口为前端 `typecheck` / `build`、Electron `build`、Maven `test`。前端和桌面没有独立 lint 脚本。发布由 electron-builder 打包 Java sidecar 与运行时。

## 页面和组件清单

| 入口 | 功能 | 主要组件 |
| --- | --- | --- |
| 全局外壳 | 窗口控制、连接与更新、导航、后台审批 | `AppLayout`、`AppSidebar`、`GlobalInteractionHost`、`HostSwitcher` |
| `/chat/:sessionId?` | 对话、会话、审批、模型和权限 | `ConversationPage`、`SessionTree`、`InputBar`、`MessageItem`、`ToolCard`、`InteractionCards`、`ModelSelect`、`PermissionModeSelect` |
| 对话工作区 | SSH、远程文件、传输、项目部署 | `SshTerminalPanel`、`ServerFileTree`、`FileEditorModal`、`UploadManager`、`DeployDock`、`WorkspacePicker`、`PanelResizer` |
| `/observability/logs` | 操作日志、筛选、结果与详情 | `ObservLayout`、`LogsPage` |
| `/observability/traces` | Agent 回合、步骤、调用详情 | `ObservLayout`、`TracePage` |
| `/settings/:section?` | 通用、模型、主机、关于 | `SettingsPage`、`SettingsModal`、`ProviderEditor`、`ModelListEditor`、`HostFormModal` |

## 优先级

1. 统一主题、焦点和对比度。按语义定义应用底、工作面、次级面、状态色、排版、密度与动效，旧组件可通过变量映射逐步迁移。
2. 让导航、会话、主机和工作区的层级清晰。减少外壳圆角浮层与多重边框，把窄栏按钮的可访问名称、选中态和键盘反馈做成同一套规则。
3. 让 AI 当前状态可感知。现有投影已有回合、工具、审批、断线和终态，欢迎区和执行进度应共享同一个状态组件。保留审批与结果内容的视觉优先级。
4. 用相同的表面、按钮、输入、分隔和密度收拢设置、日志、追踪、终端和文件列表。保留各业务页面的信息结构和滚动边界。
5. 在 Electron 的真实窗口验证亮暗、缩放、键盘焦点、减少动效及 `file:` 资源路径。

## 参考源码与集成策略

- Aora Bot 本地 `main` 为 `164ffa38b3c27a8512e7c09cfceb7cf0c98f5144`。根目录与 `engine`、`element`、`react`、`surfaces` 的 `LICENSE` 内容相同，均为 Aora Bot License 1.1。商业授权另见根目录 `LICENSE-COMMERCIAL.md`。本地远端跟踪分支 `origin/emotion-ball` 使用不同社区许可。
- `ARCHITECTURE.md`、`engine/src/sim/simulation.ts`、`render/vector/live.ts`、`ticker.ts`、`auto-pause.ts` 说明了状态到快照、SVG 增量更新、五官插值、共享帧循环和可见性暂停。`element/src/element.ts` 有卸载清理，`react/src/stage/CharacterStage.tsx` 有共享舞台。`engine` 无运行时依赖，`element` 依赖 `engine`，`react` 还要求 React / React DOM ≥19，`surfaces` 的 peer 依赖包含两者。
- Aora Bot 许可对发行者资格、源码声明和公开署名有条件，且约束角色造型与数据。用户随后确认当前发行主体符合免费使用条件。选择方圆兼具的 `tofu` 轮廓和两段缓动，保留上游许可。五官、状态表达和渲染由 Aye 独立实现。
- 已读取桌面目录的 `icon-hover-adjustable.html`。该文件有 15 个图标、原版与优化版的两组数据、局部关键帧、线宽和尺寸控制。用户随后确认可使用和发行。正式界面选择六枚适合真实功能的参考图形，开发台可以读取原文件进行两版对比。

实施顺序为语义主题、桌面外壳、动态侧栏图标、原创角色、会话接入、业务页面统一和实机验收。
