# UI 重构参考来源

| 来源 | 检查版本 | 原始位置 | 应用中的使用 |
| --- | --- | --- | --- |
| Aora Bot | `main` · `164ffa38b3c27a8512e7c09cfceb7cf0c98f5144` · engine `0.2.0` | `packages/engine/src` 中 `render/character.ts`、`core/palette.ts` 及其相对导入 | 源码放在 `ai-character/aora/`。角色预设取自 `core/cast.ts` 的 `dot`、`mochi`。保留原始路径、五官、状态、弹簧、SVG 渲染、待机和可见性调度。裁剪其他造型和面部注册数据、节日主题及像素和颜文字渲染入口。 |
| Motion Icons V7 | 本地文件 SHA-256 `1CB82751F7B5A37294EBB05F19DBF59117D9D42C8F77D213A5726992CFBF17098` | `C:/Users/Administrator/Desktop/kimi-motion-icons-adjustable/icon-hover-adjustable.html` 中 `ICONS` 和 `<style>` | 用户确认 SVG 和关键帧可使用及发行。现用 `monitor`、`plug`、`ppt`、`file`、`code`。对话改用 Aye 绘制的消息气泡。 |

本地 Aora Bot 根目录与引擎包的许可文件相同，均为 Aora Bot License 1.1。用户已确认 aye-aye 当前发行主体符合免费使用条件。保留逐字节一致的 `LICENSE.aora-bot`，第三方声明及「关于」提供公开署名。桌面打包配置把许可复制到 `resources/LICENSE.aora-bot`。前端依赖表未引入 Aora Bot 包。

本轮在本地引擎中加入视线跟随幅度、短时眼神反馈和调用原生眨眼序列的控制接口。既有弹簧插值和共享调度器继续驱动这些动作。

上游原始文件见 [Aora Bot LICENSE](https://github.com/sam70361/aora-bot/blob/164ffa38b3c27a8512e7c09cfceb7cf0c98f5144/LICENSE) 和 [商业授权通用条款](https://github.com/sam70361/aora-bot/blob/164ffa38b3c27a8512e7c09cfceb7cf0c98f5144/LICENSE-COMMERCIAL.md)。
