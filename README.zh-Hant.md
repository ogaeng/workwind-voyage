# <img src="art/brand/workwind.png" width="381" alt="Workwind Voyage">

[English](README.md) · [한국어](README.ko.md) · [简体中文](README.zh-Hans.md) · **繁體中文** · [日本語](README.ja.md)

**忙風遠航**是一款安靜無聲的像素航海遊戲。把工作交給代理人，選好下一座港口，就能揚帆出海。代理人工作多久，船就航行多久。工作一停，風也跟著停。海上遇到事情，船員會等你回來拿主意。

[官方網站](https://workwind.ogaeng.com/zh-hant/) · [觀看預告片（20秒）](https://youtu.be/FzCUMDDzJHE) · [更新紀錄](CHANGELOG.md)

<p align="center">
  <img src="docs/screens/zh-Hant/sea.webp" width="32%" alt="航行中的帆船與甲板長的對話">
  <img src="docs/screens/zh-Hant/market.webp" width="32%" alt="玻璃灣市場的貨物與行情">
  <img src="docs/screens/zh-Hant/fight.webp" width="32%" alt="與紅帆的海戰">
</p>

## 從初次啟航到引退

往來各港口做生意，接委託賺取旅費。招募船員、改裝船隻，海戰時先看準對手的下一招。探索四片海域，為隱藏的島嶼命名。準備最後航程時，可以查看還缺多少貨物、曾在哪座港口見過。船長實現夢想後就能引退，留下航海紀錄。下一任船長將展開新的旅程。

支援繁體中文、簡體中文、韓文、英文和日文。航行時點選地球圖示即可切換語言，進度和自己取的名字都會保留。

## 安裝

選擇其中一個應用程式即可，兩者不共用存檔。解壓縮可信任的發行套件後，請在對應的資料夾中使用 POSIX 相容的命令列執行以下指令。

### Paseo 0.22.3 以上

**更新至 0.1.1 時**，請使用同一版本的發行套件，一併替換背景服務外掛程式資料夾中的伺服器端與用戶端檔案。在執行背景服務的電腦上執行 `paseo plugin reload workwind-voyage`。若為了備份而停用外掛程式，請改為執行 `paseo plugin enable workwind-voyage`。再於所有已連線的裝置上關閉並重新開啟遊戲。舊版用戶端無法與新版伺服器通訊。

外掛程式並未在沙箱中執行，可存取背景服務所在電腦的檔案、登入憑證和網路。**請只安裝可信任的程式碼。**

開啟 **Settings → Plugins → Enable plugins**，在執行背景服務的電腦上進入含有 `paseo-plugin.json` 的資料夾。

```sh
paseo plugin add "$PWD"
```

請保留該資料夾，從側邊欄開啟遊戲。手機連上同一個背景服務也能接著玩。語言設定依裝置儲存。執行 `paseo plugin remove workwind-voyage` 可移除外掛並保留存檔。

### Orca Desktop 1.4.324 以上

請先在 **Settings → Plugins → Turn on plugins** 啟用外掛。在 Linux 終端機中，請使用 `orca-ide` 取代 `orca`。

在同時含有 `orca-plugin.json`、`worker.mjs` 和 `panel.html` 的資料夾執行下列指令（已在 1.4.324 驗證）。若只有原始碼，請[先建置套件](CONTRIBUTING.md#build-for-orca)。

```sh
orca plugin install "$PWD"
```

外掛程式以你的使用者權限執行。請核對資料夾及所需權限，再執行 Orca 顯示的核准指令。從右側面板開啟 **Workwind Voyage**。同一設定檔的視窗共用船隻和語言設定。

若無法載入語言檔，請啟用 `experimentalPluginIsolatedFrames`，再重新開啟面板。若設過 `ORCA_PLUGIN_ISOLATED_FRAMES=0`，請移除該設定並重新啟動 Orca。解除安裝前請先備份，再到 **Settings → Plugins** 移除外掛。

## 存檔與隱私

遊戲會讀取工作狀態，但不讀取對話或檔案內容。遊戲本身不會呼叫 AI，也不會將資料傳送到外部伺服器。

- Paseo：`~/.paseo/plugin-data/workwind-voyage/`。若有設定 `PASEO_HOME`，則為 `$PASEO_HOME/plugin-data/workwind-voyage/`。存檔可能包含工作標題、工作時間，以及代理人、工作區、工作回合和待核准請求的 ID。
- Orca：[目前設定檔所在資料夾](PRIVACY.md#orca-profile-locations)下的 `workwind-voyage/`。儲存替代識別碼，不儲存工作標題或路徑。

還原前，請先在背景服務停用 Paseo 外掛，或完全結束 Orca，再複製整個存檔資料夾。如果遊戲進入唯讀模式，請保留原檔並參閱[復原步驟](PRIVACY.md#backup-and-recovery)。

請透過 **Issues** 回報問題或提出建議。請勿公開存檔或實際工作標題。[安全問題通報](SECURITY.md) · [參與開發](CONTRIBUTING.md)

文字、圖片與程式碼使用了生成式 AI。原創文字、圖片與程式碼採用 [MIT 授權](LICENSE)。
