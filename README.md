# Codex 棱镜 · Prism for Codex on macOS

把 [Obsidian Prism](https://github.com/RMvdesi/obsidian-prism) 的输入框光效和像素伙伴带到 Codex 桌面端。当前是社区移植原型。

![Codex 桌面端实测，光标从左扫到右](demo.gif)

- 彩虹亮边和底部柔光跟随鼠标，移开后淡出。
- 橙色小螃蟹和紫猫沿用上游动画引擎，支持点击和拖拽。 在 Codex 中按 `⌘⌥S` 打开侧边聊天，两只宠物会跟随你在主聊天与侧边聊天的输入框间跳转。
- 在「设置 → 外观」分别开关主题和宠物。系统减少动态效果时，光带退化为原位淡入淡出。

## 在 Mac 上体验

需要安装官方桌面客户端 `/Applications/ChatGPT.app`。脚本优先使用客户端随附的 Node，也可使用 Node.js 22 或更新版本。已在 Apple 芯片 Mac 上验证。

下载源码并在项目目录运行以下命令。若已有正在运行的 Codex，弹窗会先请你确认是否重新打开。

```bash
/bin/zsh ./open-prism.command
```

希望窗口刷新后继续自动加载时，可以在另一个终端保持以下命令运行。平时可直接在「设置 → 外观」关闭主题。若想关掉这次主题并结束本机调试接口，退出客户端即可。

```bash
/bin/zsh ./open-prism.command watch
```

启动器通过随机的本地回环端口加载样式，依赖当前客户端界面结构。用普通图标彻底重新打开 Codex 时，可能需要再次确认重开。此原型支持 macOS。

## 上游与许可

宠物引擎基于 [@RMvdesi](https://github.com/RMvdesi) 的 [Obsidian Prism v1.0.9](https://github.com/RMvdesi/obsidian-prism/tree/v1.0.9)。移植版补充了 macOS 窗口焦点判断，并把输入框与外观设置接到 Codex。项目采用 GPL-3.0-only，原始声明见 [LICENSE](LICENSE)、[NOTICE](NOTICE) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

这是独立社区项目，与 Obsidian Prism 上游及 OpenAI 无官方从属关系。
