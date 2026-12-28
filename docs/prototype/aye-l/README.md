# aye-aye 对话首页原型

直接用浏览器打开 [index.html](./index.html)。这里的主机、指标、文件列表、运行结果都是示例。页面不连接服务器，也不请求模型。选择的文本文件只在页面内读取，刷新后丢弃本次操作。

## 试一遍排查日志

1. 将鼠标移到「排查日志」上，观察左下角的日志节点、连接线和输入框里的浅灰预览。先写一句话，再移到任务上，已有草稿会保留。
2. 选中任务，改成最近 24 小时。输入框会更新自动填入的请求。手动编辑后再切换参数，正文保持不变，所选范围留在工具栏。
3. 粘贴六行以上的示例文本，点击折叠后的附件可编辑。发送预览后可以停止，停止时草稿仍在。
4. 等预览完成，展开示例结果。切换主机可以查看不同任务，左栏仍保留跨主机的对话。

输入框键入 `/` 可选任务，用方向键和回车确认。`Ctrl K` 搜索对话。右上角切换主题，底部可暂停图形动画。页面遵循系统的减少动态效果设置。

## 设计取舍

| 参考 | 在原型中的处理 |
| --- | --- |
| [Bencho · Hub diagram](https://bencho.dev/blocks/hub-diagram) | 四个节点分别关联四项任务，指针和键盘焦点只点亮当前路径。 |
| [奇思喵想](https://www.qisimiaoxiang.com.cn/) 的设备线框图标、[StyleKit 后台风格](https://www.stylekit.top/zh/styles?scenario=dashboard) | 用一致的线宽和留白表现设备及任务，细格线只留在主机周围。 |
| [Originkit · Opal Drape Stack](https://www.originkit.dev/components/iridescent-reverie) | 将层间阴影、边缘透光和局部移动的高光用在主机顶盖上。 |
| [Watermelon UI · Contextual AI Bar](https://ui.watermelon.sh/animated-components/contextual-ai-bar) | 快捷任务与参数共用一行，选择任务后保留输入区位置。 |
| [Ruixen · Smart Paste Input](https://ruixen.com/docs/components/smart-paste-input) | 长文本折叠成可打开、可编辑、可移除的本地附件。 |
| [BoardUI · Agent Thinking](https://www.boardui.com/components/agent-thinking)、[Transitions · Thinking states](https://transitions.dev/transitions/thinking-states/) | 用点阵、动作名称与耗时显示当前阶段，完成后停止扫光。 |
| [shadcn/ui · Trace](https://ui.shadcn.com/docs/components/base/trace) | 先给出结果摘要，再按需展开。 |

图形用内联 SVG 绘制，沿用项目已有的品牌和图标。没有安装外部组件，也没有把示例任务写入正式项目。
