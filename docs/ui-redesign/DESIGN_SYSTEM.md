# Aye 设计系统

## 色彩和排版

`src/styles/tokens.css` 是应用语义变量的入口。浅色工作区为白色，侧栏和强调采用雾蓝灰，深色使用对应的深蓝灰。`--app-background` 和 `--sidebar-background` 用于外壳，`--surface` 用于主工作面和浮层，`--surface-secondary` 用于工具栏或内嵌内容。使用 `--text-primary`、`--text-secondary`、`--text-muted` 表示层级。强调操作使用 `--accent` / `--on-accent`，选择和焦点分别用 `--selected`、`--focus`。状态配合文字使用 `--success`、`--warning`、`--error`。Aora 角色使用自己的原版调色板。

界面使用本机 Segoe UI 及中文系统回退，终端、日志字段和代码使用本机等宽字体。常用字号为 12 / 13 / 14 px。正文和长文本各有统一行距。页头使用 20 px，欢迎标题根据宽度在 26–34 px 之间。

## 密度与组件

- 间距以 4 px 为基本单位。页面横向留白用 `--page-gutter`，普通控件使用 32 px，紧凑控件 28 px，常用列表行 34 px。
- 圆角分为 5 / 7 / 12 px。相邻工作面用单线分隔，阴影主要用于浮层。
- Ant Design 消费相同主题值和明暗算法，保留已使用的输入、选择、开关、弹窗、反馈等交互。原生按钮和现有 `dsh-*` 原语消费相同颜色、焦点环和控件规格。
- 内容按用途选布局。日志和追踪使用列表及详情，终端和文件是并列工作面，设置使用分区表单。
- 常用图标以 18 px 呈现，控制台和列表使用 16 px，单独强调的入口可用 20 或 24 px。装饰图标从辅助技术隐藏，纯图标按钮提供可访问名称。

## 动效

`--duration-fast` 用于悬停和聚焦，`--duration-normal` 用于面板和状态，`--duration-emphasis` 用于图标一次性表现。`--easing-standard`、`--easing-emphasized`、`--hover-motion`、`--state-transition` 提供共同的节奏。减少动态效果时保留文字和最终图形状态。
