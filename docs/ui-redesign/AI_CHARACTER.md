# AI 角色

Aye 首页使用 Aora Bot Circle（`dot`，`capsule` 五官），ORBIT 浅色外观用 `#EFEADC` 和 `#C9C4B8`，深色外观用 `#DED9CB` 和 `#A7A89D`。欢迎区轨道作为独立构图，角色本身沿用原版表情和弹簧。预览也提供 Mochi（`mochi`，`cute` 五官），沿用上游蓝色调色板。两者均使用原版 `vector/solid` 的形状数据和面部拟合。源码和许可见 `THIRD_PARTY_SOURCES.md`。

`AICharacter` 支持 `state`、`size`、`shape`、`motionEnabled` 和 `followPointer`。组件挂载本地移植的 `createCharacter`，切换状态调用控制器的 `update`，卸载调用 `destroy`。上游的共享帧调度器、弹簧、眨眼、视线与待机动作驱动 SVG。开启减少动态效果后按上游静止模式渲染，隐藏或离开视口时暂停。

## 对话页状态

| 状态 | 数据来源 |
| --- | --- |
| `idle` | 无当前回合 |
| `thinking` | 正在提交回合，或 SSE 回合运行中且未执行工具 |
| `working` | SSE 投影中存在正在运行的工具 |
| `waiting` | SSE 投影中存在等待审批或用户答复的交互 |
| `success` | SSE `turn/end` 为 `completed`，映射 Aora `happy` |
| `error` | 启动请求失败，或回合为 `error`、`blocked`、`max_tokens`，映射 Aora `sad` |
| `paused` | SSE 回合被停止（`aborted`），映射 Aora `bored` |
| `disconnected` | 运行中事件流断开／重连，或回合以 `interrupted` 结束，映射 Aora `confused` |

回合运行时先判断事件流断线，然后判断审批／问答、工具和模型阶段。历史回合重载依据现有会话投影保留的终态。角色动效时长只影响渲染，业务状态来自既有事件与 API 返回值。

从 Vite 打开 `/ai-character.html`，选择 Circle 或 Mochi，再手动切换八个状态。「就绪」时保留呼吸、自然眨眼和眼神漂移，进入角色区域时轻抬眼，点击时眨眼一次。对话中的终态表情在实际结束约 2.8 秒后回到待机，状态文字继续显示回合结果。鼠标反馈仅在待机且启用动画时生效。预览使用与对话页相同的角色组件，手动控制只存在于开发入口。
