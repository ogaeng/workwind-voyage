# <img src="art/brand/workwind.png" width="381" alt="Workwind Voyage">

[English](README.md) · [한국어](README.ko.md) · **简体中文** · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md)

**工风远航**是一款没有声音的像素航海游戏。把任务交给智能体，选好下一座港口，就能扬帆出海。智能体工作多久，船就航行多久。工作一停，风也停了。海上遇到事情，船员会等你回来做决定。

[官方网站](https://workwind.ogaeng.com/zh-hans/) · [观看预告片（20秒）](https://youtu.be/FzCUMDDzJHE) · [更新记录](CHANGELOG.md)

<p align="center">
  <img src="docs/screens/zh-Hans/sea.webp" width="32%" alt="航行中的帆船和甲板长的对话">
  <img src="docs/screens/zh-Hans/market.webp" width="32%" alt="玻璃湾市场的货物与行情">
  <img src="docs/screens/zh-Hans/fight.webp" width="32%" alt="与红帆的海战">
</p>

## 从第一次出航到退隐

在港口间做买卖，接委托赚取航费。招募船员，改装船只，海战时先看清对手的下一招。探索四片海域，给隐藏的岛屿起名。准备最终航程时，可以查看还缺多少货物、曾在哪座港口见过它们。船长实现梦想后便能退隐，留下航海记录，下一任船长将开启新的旅程。

支持简体中文、繁体中文、韩语、英语和日语。航行中点地球图标即可切换语言，进度和自己起的名字都会保留。

## 安装

只需选择一个应用，两者不共享存档。请解压可信的发行包，进入对应目录，用 POSIX 兼容的命令行运行以下命令。

### Paseo 0.22.3 或更高版本

**更新到 0.1.1 时**，请用同一版本的发行包一起替换守护进程插件目录中的服务端和客户端文件。在运行守护进程的电脑上执行 `paseo plugin reload workwind-voyage`。如果为备份停用了插件，请改为执行 `paseo plugin enable workwind-voyage`。然后在所有已连接的设备上关闭并重新打开游戏。旧版客户端无法与新版服务端通信。

插件不在沙箱中运行，能访问守护进程所在电脑上的文件、凭据和网络。**请只安装可信的代码。**

开启 **Settings → Plugins → Enable plugins**，在守护进程所在的电脑上进入包含 `paseo-plugin.json` 的目录。

```sh
paseo plugin add "$PWD"
```

保留该目录，从侧边栏打开游戏。手机连接同一个守护进程也能继续玩。语言按设备保存。运行 `paseo plugin remove workwind-voyage` 可移除插件并保留存档。

### Orca Desktop 1.4.324 或更高版本

请先在 **Settings → Plugins → Turn on plugins** 中启用插件。在 Linux 终端中，请用 `orca-ide` 代替 `orca`。

在同时包含 `orca-plugin.json`、`worker.mjs` 和 `panel.html` 的目录中运行以下命令（已在 1.4.324 验证）。如果只有源码，请[先构建安装包](CONTRIBUTING.md#build-for-orca)。

```sh
orca plugin install "$PWD"
```

插件进程以你的用户权限运行。核对目录和权限后，再执行 Orca 显示的批准命令。从右侧面板打开 **Workwind Voyage**。同一用户配置下的窗口共享船只和语言设置。

如果无法读取语言文件，请开启 `experimentalPluginIsolatedFrames`，重新打开面板。如果设置了 `ORCA_PLUGIN_ISOLATED_FRAMES=0`，请取消该设置并重启 Orca。卸载前先备份存档，再从 **Settings → Plugins** 移除插件。

## 存档与隐私

游戏读取工作状态，不读取对话或文件内容。游戏本身不调用 AI，也不向外部服务器发送数据。

- Paseo：`~/.paseo/plugin-data/workwind-voyage/`。如果设置了 `PASEO_HOME`，则为 `$PASEO_HOME/plugin-data/workwind-voyage/`。存档可能包含任务标题、工作时长，以及智能体、工作区、任务轮次和待批准请求的 ID。
- Orca：[当前配置目录](PRIVACY.md#orca-profile-locations)下的 `workwind-voyage/`。保存替代标识符，不保存任务标题或路径。

恢复前，请在守护进程中停用 Paseo 插件或完全退出 Orca，再复制整个存档目录。如果游戏进入只读模式，请保留原件，参阅[恢复步骤](PRIVACY.md#backup-and-recovery)。

请通过 **Issues** 报告问题或提出建议。不要公开存档或实际任务标题。[安全问题报告](SECURITY.md) · [参与开发](CONTRIBUTING.md)

文字、图像与代码使用了生成式 AI。原创文字、图像与代码采用 [MIT 许可证](LICENSE)。
