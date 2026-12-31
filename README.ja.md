# <img src="art/brand/workwind.png" width="381" alt="Workwind Voyage">

[English](README.md) · [한국어](README.ko.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · **日本語**

**仕事風の航海**は、エージェントが働いた時間だけ船が進む、音の出ないピクセルアートの航海ゲームです。仕事を任せたら、次の港へ出航しましょう。仕事が止まれば風もやみます。海で何かが起きたら、船員たちは船長の判断を待ちます。

[公式サイト](https://workwind.ogaeng.com/ja/) · [紹介動画を見る（20秒）](https://youtu.be/FzCUMDDzJHE) · [更新履歴](CHANGELOG.md)

<p align="center">
  <img src="docs/screens/ja/sea.webp" width="32%" alt="航海中の船と甲板長のせりふ">
  <img src="docs/screens/ja/market.webp" width="32%" alt="ガラス湾の市場と交易品の相場">
  <img src="docs/screens/ja/fight.webp" width="32%" alt="赤い帆との海戦">
</p>

## 最初の出航から引退まで

港ごとの相場を見て交易し、依頼を引き受けて航海資金を稼ぎます。船員を集めて船を改造し、海戦では相手の次の一手を読んでください。4つの海域を巡り、隠れた島に名前を付けましょう。最後の航海に足りない品や、以前その品を見かけた港は出航前に確認できます。夢をかなえた船長は航海記録を残し、次の船長に代を譲ります。

日本語、韓国語、英語、中国語（簡体字・繁体字）に対応しています。地球儀ボタンで言語を変えても、進行状況や自分で付けた名前は変わりません。

## インストール

使うアプリを1つ選んでください。セーブデータはアプリ間で共有されません。信頼できる配布ファイルを展開し、以下のコマンドをそのフォルダーで実行します（POSIX シェル用）。

### Paseo 0.22.3 以降

**0.1.1 に更新する場合**は、デーモンのプラグインフォルダー内のサーバーとクライアントのファイルを、同じリリースのものにまとめて入れ替えてください。デーモンを実行しているマシンで `paseo plugin reload workwind-voyage` を実行します。バックアップのために無効にした場合は、代わりに `paseo plugin enable workwind-voyage` を実行します。接続中のすべての端末でゲームを開き直してください。古いクライアントは新しいサーバーと通信できません。

プラグインは隔離されず、デーモンが動く端末のファイルや認証情報、ネットワークにアクセスできます。信頼できるコードだけを使ってください。

**Settings → Plugins → Enable plugins** をオンにし、デーモンが動く端末で `paseo-plugin.json` のあるフォルダーに移動します。

```sh
paseo plugin add "$PWD"
```

フォルダーは移動せず、サイドバーからゲームを開きます。同じデーモンに接続すればスマートフォンでも遊べます。言語設定は端末ごとに保存されます。`paseo plugin remove workwind-voyage` で削除しても航海記録は残ります。

### Orca Desktop 1.4.324 以降

まず **Settings → Plugins → Turn on plugins** でプラグインを有効にします。Linux の端末では `orca` の代わりに `orca-ide` を使ってください。

`orca-plugin.json`、`worker.mjs`、`panel.html` がそろったフォルダーで実行します（1.4.324 で確認）。ソースしかない場合は[先にビルド](CONTRIBUTING.md#build-for-orca)してください。

```sh
orca plugin install "$PWD"
```

ワーカーはユーザー権限で動きます。フォルダーと権限を確認し、Orca が示す承認コマンドを実行してください。右パネルで **Workwind Voyage** を開きます。船と言語設定は同じプロファイルのウィンドウ間で共有されます。

言語ファイルを読み込めないときは `experimentalPluginIsolatedFrames` をオンにしてパネルを開き直します。`ORCA_PLUGIN_ISOLATED_FRAMES=0` を設定していたら解除し、Orca を再起動します。削除はバックアップ後に **Settings → Plugins** から行います。

## 保存とプライバシー

ゲームは作業状態を読み取りますが、会話やファイルの中身は読みません。ゲーム自体が AI を呼び出したり、外部にデータを送ったりすることもありません。

- Paseo：`~/.paseo/plugin-data/workwind-voyage/`（指定時は `$PASEO_HOME/plugin-data/workwind-voyage/`）。作業タイトル、作業時間、エージェント・ワークスペース・ターン・承認待ちのリクエストの ID が残る場合があります。
- Orca：[使用中のプロファイル](PRIVACY.md#orca-profile-locations)内の `workwind-voyage/`。タイトルやパスの代わりに代替識別子を保存します。

復元前に Paseo のプラグインを無効にするか Orca を完全に終了し、保存フォルダー全体をコピーしてください。読み取り専用になった場合は、元の記録を消さずに[復旧手順](PRIVACY.md#backup-and-recovery)を確認してください。

不具合や要望は **Issues** へ。保存ファイルや実際の作業タイトルは公開しないでください。[セキュリティ報告](SECURITY.md) · [開発への参加](CONTRIBUTING.md)

文章・絵・コードに生成AIを使用しています。オリジナルの文章・絵・コードは [MIT ライセンス](LICENSE) で公開しています。
