<div align="center">

<img src="assets/logo.svg" alt="agy-playwright-browser logo" width="84" height="84" />

# agy-playwright-browser

**Google Antigravity 向け マルチセッション並列・バックグラウンド静音・承認不要ブラウザ制御プラグイン**

[![Version](https://img.shields.io/github/v/tag/lkhmm520/agy-playwright-browser?label=version&sort=semver&style=flat-square&color=38BDF8&labelColor=0F172A)](CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/ci.yml?style=flat-square&label=CI&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/ci.yml)
[![Upstream Sync](https://img.shields.io/github/actions/workflow/status/lkhmm520/agy-playwright-browser/upstream-sync.yml?style=flat-square&label=upstream%20sync&labelColor=0F172A)](https://github.com/lkhmm520/agy-playwright-browser/actions/workflows/upstream-sync.yml)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-22C55E?style=flat-square&logo=node.js&logoColor=white&labelColor=0F172A)](#クイックスタート)
[![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge-2563EB?style=flat-square&labelColor=0F172A)](#ブラウザ対応状況)
[![Platforms](https://img.shields.io/badge/platform-macOS%20%7C%20Linux%20%7C%20Windows-64748B?style=flat-square&labelColor=0F172A)](#クイックスタート)
[![MIT License](https://img.shields.io/badge/license-MIT-22C55E?style=flat-square&labelColor=0F172A)](LICENSE)

[English](README.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · **日本語** · [クイックスタート](#クイックスタート) · [AI 自動セットアップ](INSTALL.md) · [ブラウザ対応](#ブラウザ対応状況) · [コマンド一覧](#コマンドリファレンス) · [変更履歴](CHANGELOG.md)

</div>

<br />

**`agy-playwright-browser`** は、Microsoft 公式の [`@playwright/cli`](https://github.com/microsoft/playwright-cli) と [`Playwright Extension`](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm) を活用した **Google Antigravity** 向けネイティブプラグインです。普段ログイン済みの **Google Chrome** または **Microsoft Edge** を、複数の Antigravity 会話から**同時に並列制御**・**バックグラウンド静音実行（フォーカスを奪わない）**・**トークン自動認証（毎回承認不要）**で操作でき、API リクエスト／レスポンスとコンソールログの検証もそのまま行えます。

| 並列セッション分離 | バックグラウンド静音 | ログイン状態＆自動認証 | 上流バージョン自動追従 |
| :---: | :---: | :---: | :---: |
| **会話ごとのタブグループ**<br><sub>タスク主題を自動表示</sub> | **デフォルト背景実行**<br><sub>操作中のタブや窓を邪魔しない</sub> | **トークン自動読込**<br><sub>Chrome / Edge の認証状態を維持</sub> | **毎日自動チェック**<br><sub>互換テスト通過後に自動リリース</sub> |

---

## なぜこのプラグインが必要なのか？

Antigravity の標準 `@playwright/mcp --extension` は**単一の共有 stdio MCP プロセス**として動作するため、複数会話で同時にブラウザ操作を行うと `_currentTab` を奪い合い、ウィンドウのフォーカスを横取りし、切断後に `about:blank` やグレーの孤立タブグループが溜まってしまいます。また `chrome-devtools-mcp --autoConnect` は Chrome 144 以降で再接続のたびに承認ダイアログが表示されます。

本プラグインは、**会話ごとに独立した `@playwright/cli` デーモン＋バックグラウンド設定＋トピック名タブグループ＋レガシー MCP 防止フック**でこれらを解決します。

```mermaid
flowchart LR
  C1["Antigravity 会話 A\n(注文画面検証)"] --> W1["pw-browser\n会話タイトルを自動取得"]
  C2["Antigravity 会話 B\n(API エラー調査)"] --> W2["pw-browser\n会話タイトルを自動取得"]
  W1 --> D1["独立デーモン A\n(バックグラウンド + Token)"]
  W2 --> D2["独立デーモン B\n(バックグラウンド + Token)"]
  D1 --> EXT["Chrome / Edge\nPlaywright Extension"]
  D2 --> EXT
  EXT --> G1["青タブグループ\n(注文画面検証)"]
  EXT --> G2["緑タブグループ\n(API エラー調査)"]
  EXT -. "影響なし" .-> U["ユーザーが操作中のタブ・ウィンドウ"]
```

---

## クイックスタート

**動作要件**：Node.js `>= 18`、Google Chrome または Microsoft Edge、Google Antigravity。

### 方法 1：Antigravity AI に自動セットアップを任せる（推奨）

以下のプロンプトを Antigravity のチャットに貼り付けるだけで、AI が [INSTALL.md](INSTALL.md) に沿ってクローン・依存インストール・`pw-browser doctor --json` を自動実行し、拡張機能やトークンが未設定の場合も専用ページを開いて案内します：

```text
https://github.com/lkhmm520/agy-playwright-browser の INSTALL.md を読み、agy-playwright-browser プラグインを自動でインストール・設定してください。
```

### 方法 2：ターミナル対話ウィザード（`pw-browser init`）

```bash
git clone https://github.com/lkhmm520/agy-playwright-browser.git ~/.gemini/config/plugins/agy-playwright-browser
node ~/.gemini/config/plugins/agy-playwright-browser/scripts/init.mjs
```

> [!TIP]
> すでに `~/.gemini/config/mcp_config.json` に `PLAYWRIGHT_MCP_EXTENSION_TOKEN` を設定している場合、自動的に再利用されるため再設定は不要です。

---

## ブラウザ対応状況

<table>
  <thead>
    <tr>
      <th align="left" width="28%">ブラウザ</th>
      <th align="center" width="18%">対応状況</th>
      <th align="left" width="54%">補足</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Google Chrome</strong>（全チャンネル）</td>
      <td align="center">✅&nbsp;標準対応</td>
      <td>デフォルト。並列タブグループとバックグラウンド動作を完全サポート</td>
    </tr>
    <tr>
      <td><strong>Microsoft Edge</strong>（全チャンネル）</td>
      <td align="center">✅&nbsp;標準対応</td>
      <td>同一の Playwright Extension を導入し、<code>pw-browser set-browser msedge</code> で既定化</td>
    </tr>
    <tr>
      <td><strong>Brave / Arc / Vivaldi</strong></td>
      <td align="center">⚠️&nbsp;手動設定</td>
      <td>実行ファイルパスとユーザーデータディレクトリの環境変数指定が必要</td>
    </tr>
    <tr>
      <td><strong>Firefox</strong></td>
      <td align="center">❌&nbsp;非対応</td>
      <td>Chromium 固有の <code>chrome.debugger</code> / <code>chrome.tabGroups</code> API が必要</td>
    </tr>
    <tr>
      <td><strong>Safari</strong></td>
      <td align="center">❌&nbsp;非対応</td>
      <td>Chrome 拡張機能および CDP デバッグ基盤が利用できないため</td>
    </tr>
  </tbody>
</table>

---

## コマンドリファレンス

```bash
# セットアップ・診断・ブラウザ設定
pw-browser init                           # 対話型ウィザード（ブラウザ選択・拡張機能・Token）
pw-browser doctor [--json]                # 拡張機能・Token・CLI・バックグラウンド設定を確認
pw-browser set-browser chrome|msedge      # デフォルトブラウザを保存
pw-browser open-extension-store           # Playwright Extension ストアページを開く
pw-browser open-token-page                # 拡張機能の Manage clients ページを開く
pw-browser set-token "<TOKEN>"            # ~/.playwright/extension-token に保存 (0600)
pw-browser upgrade                        # プラグイン本体と @playwright/cli を最新版へ更新

# ページ遷移・操作（--title または会話タイトルでタブグループを自動命名）
pw-browser --title "注文画面確認" goto "https://example.com"
pw-browser goto "https://example.com"
pw-browser snapshot
pw-browser click e12
pw-browser fill e5 "検索ワード"
pw-browser eval "() => document.title"

# API 通信・コンソール調査
pw-browser requests
pw-browser request 7
pw-browser request-headers 7
pw-browser request-body 7
pw-browser response-body 7
pw-browser console error

# タブ操作・終了処理
pw-browser tab-list
pw-browser tab-new "https://example.com/page-2"
pw-browser close                          # このセッションのタブだけ閉じて切断（推奨）
pw-browser detach                         # タブを開いたまま切断
pw-browser list
```

---

## 上流依存パッケージの自動同期

[upstream-versions.json](upstream-versions.json)・[scripts/check-upstream.mjs](scripts/check-upstream.mjs)・[.github/workflows/upstream-sync.yml](.github/workflows/upstream-sync.yml) により、毎日 `02:00 UTC`（日本時間 `11:00`）に `@playwright/cli`・`@playwright/mcp`・`playwright-core`・`Playwright Extension` の最新バージョンを確認します。更新を検知すると自動で `npm run test:compat` 互換テストを実行し、通過した場合のみバージョン更新・[CHANGELOG.md](CHANGELOG.md) 追記・GitHub Release 発行を自動で行います。ローカル側は `pw-browser upgrade` 1 コマンドで最新化できます。

---

## 制限事項・トラブルシューティング

- **同一オリジンのログイン状態共有**：タブとフォーカスは完全分離されますが、同一プロファイルの Cookie／Storage は共有されます。同じドメイン上で並列にアカウント切替やログアウトを行わないでください。
- **手動 F12 との競合**：Chromium は 1 タブにつき 1 つの `chrome.debugger` しか接続できません。接続が切れる場合は対象タブの手動 DevTools を閉じてください。
- **デバッグ通知バー**：ブラウザ上部の「Playwright Extension がデバッグを開始しました」バーは仕様上非表示にできません。**「キャンセル」を押すと全セッションが切断されます**。

---

## License

[MIT](LICENSE)
