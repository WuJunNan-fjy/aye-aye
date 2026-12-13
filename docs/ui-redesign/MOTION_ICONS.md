# Motion Icons

`MotionIcon` 使用类型化的 SVG 注册表，支持 `name`、`size`、`strokeWidth`、`color`、`active`、`disabled`、`motion` 和 `className`。导航使用 18 px。V7 图标保留 1.35 px 非缩放描边，并继续接受尺寸和线宽参数。组件使用 `currentColor`，装饰图形隐藏于辅助技术。按钮负责可访问名称和按下、选中等状态。

```tsx
<button type="button" aria-label="设置">
  <MotionIcon name="settings" size={18} />
</button>
```

最近的按钮、链接或 `data-motion-trigger` 在鼠标进入和键盘聚焦时触发一次。即使指针先离开，局部路径也能播放到结束。播放中的重复触发被合并。结束、取消和卸载会清理播放标志与监听器。系统减少动效以及 `motion={false}` 时显示静态图形。允许通过 `ref.replay()` 用于演示重播。

| Aye 位置 | V7 造型 | 保留的局部动效 |
| --- | --- | --- |
| 对话 | Aye 消息气泡 | 两条消息线错峰展开，约 384 ms 完成 |
| 观测 | `monitor` | 屏幕波形扫过 |
| 主机 | `plug` | 插头抬起，连接信号显现 |
| 操作日志、文件 | `file` | 折角和逐行写入 |
| Agent 追踪 | `ppt` | 柱线错峰生长 |
| 终端 | `code` | 提示符、短横线和光标 |

折叠、新会话和设置沿用对应的 Aye 功能图形。其余九枚参考图标可从本地文件在开发台浏览，正式界面按业务语义采用上表的图形。

## 开发工作台

在 `apps/aye-frontend` 执行 `pnpm dev`，打开 Vite 端口的 `/motion-icons.html`。工作台可选图标、调尺寸和线宽、重播并对照 16 / 18 / 20 / 24 px 和亮暗背景。选择本地 `icon-hover-adjustable.html` 后可对照其原版和优化版。参考文件只在页面内解析两组 JSON，SVG 以图像加载。独立 HTML 无正式应用路由，生产构建仅以 `index.html` 为入口。
