# aye-aye 桌面原型

直接用 Chrome 或 Edge 打开 `index.html`。所有页面都在本地运行，不需要启动 Java、Electron 或开发服务器。方案 A 的布局切换入口在左上角品牌旁，侧栏收起时可在右上角「更多操作」中切换。三个方案均可用 Alt + 1 / 2 / 3 切换。

| 方案 | 从哪里开始 | 建议体验 |
| --- | --- | --- |
| A 专注对话 | `index.html#a` | 展开「已完成 3 项检查」，核对 app.conf，点「查看变更」，再拒绝或允许 |
| B 并排协作 | `index.html#b` | 拖动分隔线，切换文件和日志，终端输入 help 或 pwd，批准后查看模拟验证结果 |
| C 运维总览 | `index.html#c` | 切换到深色海景，按待确认筛选任务，点进主机趋势或使用快捷任务 |

三个方案均保留「我的部署」。在「API 网关」中选择「在对话中排查」即可体验生成草稿和返回部署记录。支持预览本地封面图，图片仅在当前页面使用。输入框的普通附件仅展示文件名。

Ctrl + K 搜索对话、主机和工具。Ctrl + Shift + O 新建对话。输入 / 打开快捷任务。界面右上方可重置当前方案的会话和布局。主机、站点和封面为共用示例数据。刷新后还原所有演示状态。

AI 回复、变更确认、命令、连接、文件保存和部署均为演示，未接入实际服务。请勿填写真实凭据。

## 资源

站点管理使用项目原有 React 组件和样式，用本地数据替换接口。仓库中已包含可离线运行的 `deploy-runtime.js` 和 `deployment.css`，需要同步正式组件更新时再用 Node 22 运行 `node docs/prototype/aye-studio/deploy-src/build.mjs`。海景从项目 Seaside 组件抽取，图标使用 Lucide，许可见 LUCIDE-LICENSE.txt。

布局参考 [Codex 的会话和改动审阅](https://openai.com/index/introducing-the-codex-app/) 及 [TRAE SOLO 的多工具协作](https://www.trae.ai/blog/product_solo)。
