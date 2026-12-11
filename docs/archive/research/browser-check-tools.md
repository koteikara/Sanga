> [!NOTE]
> この文書は、ブラウザ画面チェック用ツールを比べた導入前の調査（2026-11-26）です。結論は「Playwright のまま、CI と同じ版を使う」で、リポジトリの構成は変えていません。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/ai/SQUAD_BROWSER_CHECKLIST.md`、`.github/workflows/squad-checks.yml`
> 移動元: `/workspace/sanga/research/browser-check-tools.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# ブラウザ画面チェック用ツールの比較（導入前調査）

調査日: 2026-11-26（Asia/Tokyo）\
対象: koteikara/Sanga（公開リポジトリ）。検証は読むだけ。パッケージの導入、コード変更、push はしていない。

参照したコードは GitHub の `main`（この時点の先端は `4f976d5`、2026-11-26 09:10 JST にマージされた PR #418）と、同じ内容を指すローカルの `origin/main`。ボックス上のクローン `/workspace/Sanga` の作業ブランチは `95738c6` で、`origin/main` より 33 コミット遅れている。Playwright を使うスクリプト本体は両者で同じだった。`package.json` の差は、ブラウザ検証とは無関係な `check:news` / `check:ics-feed` / `check:away` の行だけ。

事実は、末尾に列挙したページとリポジトリ内のファイルから取った。

---

## 1. リポジトリの今の状態

### 依存関係

`package.json` に `dependencies` / `devDependencies` は無い。`package-lock.json` も、`playwright.config.*` も無い。`AGENTS.md` と `docs/project-structure.md` は、追加の npm 依存は持たず、Node.js 24 があれば静的検証が走ると書いている。

Playwright は**意図的にプロジェクトの依存ではない**。スクリプトは手元または CI で別に入れたモジュールを探す。

### ブラウザを使う npm スクリプト

| スクリプト | 実体 | いつ使うか |
| --- | --- | --- |
| `npm run check:production` | `node tools/check-production-pages.mjs` | 本番反映のあと、手で呼ぶ。`npm run check` には入っていない（本番へ取りに行くため、`docs/deploy-policy.md`） |
| `npm run check:squad:browser` | `node tools/check-squad-layout.mjs` | Playwright がある環境だけ。GitHub Actions では PR 時（文書のみの変更を除く）と本番デプロイ前に自動実行 |
| `check:squad:js` / `check:tools` | 上記スクリプトを `node --check` するだけ | 構文確認。Playwright は不要 |

既定の本番チェック対象は `timeline.html` と `timeline-calendar.html` の 2 ページ。`docs/deploy-policy.md` は、ページ名を並べて `squad.html calendar.html away.html home.html` も見る例を書いている。あわせておおむね 6 ページで、読み込み失敗と実行時の JavaScript エラーを拾う。見た目の目視確認や実機確認の代わりにはならない、とスクリプトと文書の両方に書いてある。

`check:squad:browser` はレイアウト検証で、幅 320 / 375 / 420 px、控え 0 / 5 / 9 / 12 人、17 フォーメーション、8 スタイルなどを実ブラウザで測る（重なり、はみ出し、見切れ、`pageerror`）。

### 使っている Playwright の API

モジュールの読み方はファイルで少し違う。どれもパッケージ名 `playwright` の `chromium` を使う。

- ESM: `import("playwright")` または `PLAYWRIGHT_MODULE`（本番チェック、スカッド、タイル補正、OGP）
- CJS: `require("playwright")`。失敗時は `NODE_PATH=$(npm root -g)` を案内（背番号の切り出し・合成）
- 座席ビュー書き出しだけは環境変数名が `PLAYWRIGHT`（`PLAYWRIGHT_MODULE` ではない）

よく使う API は次のとおり。

- `chromium.launch()`（スカッドは `{ headless: true }`。座席ビューは SwiftShader 用の `args`）
- `browser.newContext()` / `browser.newPage()`（viewport、`timezoneId: "Asia/Tokyo"`、`locale: "ja-JP"` を指定するものあり）
- `context.route()`（本番チェックは localhost 以外を中止。座席ビューは three.js の差し替え）
- `page.goto()`（`waitUntil: "networkidle"` または `"domcontentloaded"`）
- イベント: `pageerror`、`requestfailed`、`response`、`console`
- `page.evaluate()`、`page.locator()`、`page.fill()`、`page.selectOption()`
- `page.waitForTimeout()`、`waitForFunction()`、`waitForSelector()`
- `page.screenshot()`（OGP は JPEG、切り出し確認は PNG）
- `page.setContent()` / `setViewportSize()`（切り出し位置の確認）

システムに入っている Google Chrome を `channel: "chrome"` や `executablePath` で指定するコードは無い。`chromium.launch()` は、Playwright が用意した Chromium（または headless shell）を探す。

### Playwright に依存するファイルと行数

実行時にモジュールが必要な JavaScript は **7 本、合計 1,380 行**（ファイル全体の行数。すべてが API 呼び出しというわけではない）。

| ファイル | 行数 | 用途 |
| --- | --- | --- |
| `tools/check-production-pages.mjs` | 269 | 本番ページの JS エラー・読み込み失敗 |
| `tools/check-squad-layout.mjs` | 354 | スカッドの実ブラウザレイアウト |
| `tools/crop-player-numbers.js` | 196 | 背番号タイルの切り出し（CI では走らない） |
| `tools/compose-player-number.js` | 350 | 足りない背番号タイルの合成（同上） |
| `tools/measure-tile-offsets.mjs` | 93 | タイル画像のずれ計測 |
| `tools/ogp/make-ogp.mjs` | 48 | ページ別 OGP 画像の生成 |
| `experiments/stadium-3d/bake/export-scene.mjs` | 70 | 座席ビュー模型の GLB 書き出し |

CI 側は `.github/workflows/squad-checks.yml`（53 行）。`PLAYWRIGHT_VERSION` を `1.62.0` に固定し、次を実行する。

```bash
npm install --no-save --package-lock=false "playwright@${PLAYWRIGHT_VERSION}"
npx playwright install --with-deps chromium
```

そのあとローカル HTTP サーバーを立て、`BASE_URL=http://127.0.0.1:8123/squad.html npm run check:squad:browser` を呼ぶ。`static-checks.yml` は文書だけの変更ならこの重い検証を省略する。`deploy-production.yml` は変更内容にかかわらず、アップロード前に必ず `squad-checks.yml` を通す。

`check:production` 自体は GitHub Actions では走らない。

文書での言及は `AGENTS.md`、`README.md`、`docs/project-structure.md`、`docs/deploy-policy.md`、`docs/site-index.md`、`THIRD_PARTY_NOTICES.md` など。これらは実行時の依存ではない。

### 今回ボックスで「Playwright が見つからない」と失敗した理由

失敗メッセージは `tools/check-production-pages.mjs` が出す次の文言と一致する。

> Playwrightが見つかりません。ブラウザでの確認は行えません。

探している場所は次の 3 つだけである。

1. 環境変数 `PLAYWRIGHT_MODULE`
2. モジュール名 `"playwright"`（その場の `node_modules` や Node の解決パス）
3. `/opt/node22/lib/node_modules/playwright/index.mjs`

2026-11-26 時点のボックスでは、リポジトリに `node_modules` が無い。グローバル導入も無い（`npm root -g` は `/home/box/.local/lib/node_modules` だが、そこに `playwright` は無い）。`/opt/node22/...` も無い。`PLAYWRIGHT_MODULE` も未設定。`playwright` コマンドも無く、`~/.cache/ms-playwright` も無い。

つまり失敗の直接原因は、**ブラウザ本体が無いことではなく、Playwright の npm モジュールが解決できないこと**。Google Chrome は入っている（後述）が、現行スクリプトはそれを使わない。モジュールだけ入れても、続けて Playwright 用の Chromium を入れなければ `chromium.launch()` で別の失敗になる。

スクリプトと `docs/deploy-policy.md` には、別の作業環境で「Chromium だけが外部 HTTPS の握手の途中で切れる」（2026-09-09 確認）とある。そのため本番ファイルは Node の `fetch` で落とし、localhost で配ってからブラウザに読ませる。この制限を、今回のボックスで再確認してはいない。導入後も同じ回り道で足りる設計になっている。

### ボックスに既にあるもの（`which` 等、起動や導入はしていない）

| 項目 | 結果 |
| --- | --- |
| `chromium` / `chromium-browser` | 無い |
| `google-chrome` / `google-chrome-stable` | `/usr/bin/google-chrome` → `/opt/google/chrome/google-chrome` |
| バージョン | Google Chrome 156.0.8078.47（パッケージ `google-chrome-stable` 156.0.8078.47-1） |
| 導入サイズ（dpkg の Installed-Size） | 455,104 KiB（約 444 MiB） |
| 関連ライブラリ | `libnss3`、`libatk*`、`libgbm1`、`libgtk-3` などは既にある |
| Node.js / npm | v24.22.1 / 11.21.1 |
| ディスク | `/` に約 121 GiB 空き、`/workspace` に約 108 GiB 空き |

---

## 2. 比較

対象は、いまのチェック（数ページの読み込み失敗と JS エラー、スカッドの実測レイアウト、OGP や Canvas を使う作業スクリプト）に対する向き不向き。E2E フレームワークとしての総合力ではない。

最新版と日付は、開いた npm のページと GitHub Releases による。時刻は出典の UTC を Asia/Tokyo に換算した。

### 一覧

| ツール | 開いたページ上の最新安定版 | 今のチェックへの適合 | 置き換えの手間 | Linux / Actions での入れやすさと容量 | 保守 | 日本語の情報 | ブラウザ更新（セキュリティ） |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Playwright** | npm `playwright` **1.65.1**（GitHub Releases は 2026-11-13 21:46 UTC＝2026-11-14 06:46 JST）。CI は **1.62.0**（2026-07-24 21:55 UTC＝2026-07-25 06:55 JST） | 既に使っている。本番チェック・レイアウト実測・スクショ・route・pageerror のいずれも API がある | **不要**（入れるだけ） | 公式は `npx playwright install --with-deps chromium`。Chromium キャッシュの目安は公式文書で **281M**（Firefox 187M、WebKit 180M）。CI は既に Chromium だけを入れている | Microsoft が継続更新。1.65 系のブラウザは Chromium 159.0.8154.6 など | 公式文書（開いた `playwright.dev`）は英語。日本語の紹介記事は Qiita 上に複数見つかった（本文は精読していない）。日本語の翻訳サイトも検索では出たが、取得が 429 で中身は確認できず | リリースごとに対応ブラウザを更新。Playwright を上げたら `npx playwright install` をやり直す、と公式にある |
| **Puppeteer** | npm `puppeteer` **25.19.0**（ページ上の Updated は 2026-11-25 17:48 UTC＝2026-11-26 02:48 JST） | 向きは近い。Chrome / Firefox を DevTools Protocol 等で動かすライブラリ。公式の移行案内でも API は似ている。WebKit は Playwright 側が「Puppeteer は非対応」と明記 | 7 本を書き換える必要がある。イベント名や `route` の対応づけが要る。CI と文書も変更 | `npm i puppeteer` で Chrome for Testing を入れる。公式は Linux で **約 282MB**（macOS 約 170MB、Windows 約 280MB）。既定の置き場所は `$HOME/.cache/puppeteer` | Google（The Chromium Authors）が継続更新 | 公式（開いた `pptr.dev`）は英語 | 対応版の Chrome をインストール時に入れる。パッケージマネージャが install スクリプトを止めるとダウンロードされず、手動で `npx puppeteer browsers install` が必要、と公式にある |
| **Selenium WebDriver** | npm `selenium-webdriver` **4.54.0**（Updated は 2026-11-23 09:12 UTC＝2026-11-23 18:12 JST） | ブラウザ操作はできる。W3C WebDriver / BiDi でコンソールや JS エラーも扱える、と公式 WebDriver 文書にある。ただし今のスクリプトの書き方とは違う | **大きい**。`Builder` / ドライバモデルへ全面書き換え。既存の `page.route` や細かいイベント監視の移植がかさむ | npm パッケージ自体はブラウザを同梱しない。Selenium Manager がドライバを入れる、と npm の README にある。システム Chrome（このボックスには既にある）を使える。追加容量は Playwright 用 Chromium より小さく済む可能性が高いが、今回は実測していない | Selenium プロジェクトが継続更新。Node は 22 / 24 / 26 をサポートと明記 | 公式（開いた `selenium.dev` / npm）は英語 | ブラウザは主に OS や Chrome の更新に乗る。ドライバは Manager が合わせる。Playwright のように「ライブラリ版とブラウザ版をセットで固定」する方式ではない |
| **WebdriverIO** | npm `webdriverio` **10.2.0**（Updated は 2026-11-06 02:04 UTC＝2026-11-06 11:04 JST） | ブラウザ自動化はできる。npm README では既定で Puppeteer を使って Chrome 等を動かす、とある | **大きい**。テストランナー／`remote()` 前提の書き方になり、今の小さな Node スクリプトとは層が違う | Chrome が既にあれば起動できる、と README にある。フレームワーク一式になり、依存は Playwright ライブラリだけより重い | 継続更新（10 系は 2026-10 以降） | 公式（開いた npm / サイト言及）は英語 | 使うバックエンド（Puppeteer や WebDriver）と、どのブラウザを持つかに依存する |
| **Cypress** | npm `cypress` **16.4.0**（取得時点で「Published 7 hours ago」。2026-11-26） | 公式の trade-offs は「汎用の自動化ツールではない」「自分のアプリのテストが得意領域」と書いてある。テストはブラウザ内で動き、Node 側の既存スクリプトをそのまま呼べない。2 つのブラウザを同時に駆動できない、ともある | **大きい**。7 本を Cypress のテストへ作り直す必要がある。`npm run check:production` のような短い Node 起動とは合わない | npm モジュールは小さく、本体バイナリは `postinstall` で別ダウンロード、と公式にある。バイナリは大きく、プラットフォーム別。公式 CLI 例（古い 5.x）では 1 バージョンあたり約 425〜436 MB。現行 16.x の正確な容量は、開いたページには無かった（16.3.0 で未使用の TypeScript を外して小さくした、とはある）。Linux の依存パッケージも別途必要 | 継続更新（16.4.0 は調査当日） | 公式（開いた `docs.cypress.io`）は英語 | 対応ブラウザは「次の最新 3 メジャー」（Chrome / Edge / Firefox 等）。WebKit は実験的、と公式インストール文書にある |
| **jsdom** | npm `jsdom` **31.0.1**（Updated は 2026-11-13 06:36 UTC＝2026-11-13 15:36 JST） | **今の用途には足りない**。公式 README は、レイアウト（CSS による視覚的配置、`getBoundingClientRect()` や `offsetTop`）を適用範囲外とし、多くのレイアウト値は 0 を返す、と書いている。スカッドの重なり・はみ出し・見切れは測れない。実 Chromium の読み込み失敗とも同じではない | 入れ替えは小さいように見えて、検証の意味が変わる。レイアウト検証は残らない | ブラウザバイナリは不要。容量は小さい | 継続更新 | 公式は英語 | 実ブラウザを追わない（エンジンを持たない） |
| **happy-dom** | npm `happy-dom` **21.0.4**（Updated は 2026-10-20 18:05 UTC＝2026-10-21 03:05 JST） | **今の用途には足りない**。メンテナは issue #1416（2026-06-24）で、`getBoundingClientRect()` の完全な計算にはフルレンダリングが要り、Happy DOM はフルブラウザを目指しておらず、フルレンダリングは現時点で範囲外、と書いている。JSDOM も 0 を返す、ともある | jsdom と同様、レイアウト検証を捨てることになる | ブラウザ不要で軽い | 継続更新 | 公式は英語 | 実ブラウザを追わない |
| **Lighthouse CI**（`@lhci/cli`） | npm **0.16.1**（Updated は 2026-11-11 23:40 UTC＝2026-11-12 08:40 JST） | **代替にはならない**。公式 README の目的は、コミットごとに Lighthouse を回し、アクセシビリティ・SEO・パフォーマンス等の回帰を防ぐこと。読み込み失敗や JS エラーの検出、スカッドの幾何判定とは別物。将来の補完にはなり得る | 置き換えではなく、別チェックの追加になる | GitHub Actions の例がある。実行には Chrome 系が別途要る | Google Chrome チームのリポジトリ。Lighthouse 本体 13.6.0 に依存、と npm にある | 公式は英語 | 使う Chrome の更新に依存する |

### 補足（公式から取った点）

- Playwright の公式 CI 手順は `npm ci` のあと `npx playwright install --with-deps` である。**このリポジトリには lockfile も依存宣言も無い**ので、公式のその 2 行をそのまま使うことはできない。リポジトリ自身の手順（バージョン固定の `npm install --no-save`）が合う。
- Playwright はブランド付きの Google Chrome を `channel: "chrome"` で起動できる、と公式の Browsers 文書にある。現行コードは使っていない。ボックスの Chrome 156 を使うにはコード変更が要る。CI の 1.62.0 がテストした安定版チャンネルは Chrome 151 である。
- jsdom / happy-dom は単体テスト用の DOM 実装としては有力でも、今回の「実ブラウザで測る」要件とは目的が違う。

---

## 3. おすすめと、ボックスへ入れるならどうするか

**Playwright をそのまま使うのがよい。** 理由は次のとおり。

1. 既に 7 本のスクリプトと CI が Playwright の `chromium` API を使っている。置き換える実益が、今の「ボックスで本番チェックを回したい」目的に対して無い。
2. 読み込み失敗・JS エラー・レイアウト実測・スクショ・通信の遮断が、今のコードのままできる。
3. GitHub Actions はすでに Playwright 1.62.0 と Chromium だけを入れている。ボックスも同じ系統に揃えると、結果の差が出にくい。
4. Puppeteer は性質が近いが、書き換えが要るだけで、容量も同程度（公式の Linux Chrome は約 282MB）である。
5. Cypress / WebdriverIO / Selenium は、今の短い Node スクリプトより枠が大きいか、移植コストが高い。
6. jsdom / happy-dom はレイアウトを測れない。Lighthouse CI は別目的である。

バージョンは、まず **CI と同じ `playwright@1.62.0`** がよい。最新の 1.65.1 に上げるなら、Actions の `PLAYWRIGHT_VERSION` とセットで別判断にする。

### 入れ方（まだ実行していない手順）

`npm ci` は使えない（lockfile も依存も無い）。リポジトリのワークフローに合わせる。

クローン本体を汚しにくく、ボックス再作成後も残しやすい置き方の例:

```bash
# 例: リポジトリ外の作業ディレクトリ（名前に .cache / node_modules 以外を使う）
mkdir -p /workspace/sanga/browser-check
cd /workspace/sanga/browser-check
npm init -y
npm install --save-exact playwright@1.62.0

# ブラウザ本体はホームの ~/.cache ではなく、/workspace 配下へ
export PLAYWRIGHT_BROWSERS_PATH=/workspace/sanga/pw-browsers
npx playwright install --with-deps chromium
```

`--with-deps` は OS パッケージを入れる公式の方法で、権限（root / sudo）が要ることがある。このボックスには Chrome 用のライブラリが既にあるので、権限が無ければまず `--with-deps` なしの `npx playwright install chromium` を試し、足りないライブラリが出てから依存を足す、でもよい。こちらは未実行。

公式は headless だけで使うなら `--only-shell` でフルの Chromium を省ける、と書いている。現行スクリプトは `channel` を指定していないので候補ではあるが、CI は `install --with-deps chromium` であり、容量より再現を優先するなら CI と同じでよい。

容量の目安:

- Playwright 用 Chromium: 公式文書の例で **約 281MB**（キャッシュディレクトリの `du` 例）
- npm の `playwright` パッケージ自体は、ブラウザに比べて小さい（開いたページに正確な展開サイズは無かった）
- ボックスの空きは 100GB 超あり、この容量は問題にならない
- システム Chrome（約 444MB）は既にある。Playwright 用 Chromium とは別物で、今のスクリプトは後者を使う

環境変数の例（チェックを回すとき）:

```bash
export PLAYWRIGHT_BROWSERS_PATH=/workspace/sanga/pw-browsers
export PLAYWRIGHT_MODULE=/workspace/sanga/browser-check/node_modules/playwright/index.mjs
# 座席ビュー書き出しだけは変数名が違う
export PLAYWRIGHT="$PLAYWRIGHT_MODULE"
```

背番号の CJS スクリプトは `require("playwright")` なので、同じディレクトリを `NODE_PATH` に足す。

```bash
export NODE_PATH=/workspace/sanga/browser-check/node_modules
```

リポジトリ直下に `npm install --no-save --package-lock=false playwright@1.62.0` する方法は CI と同じで、`import("playwright")` がそのまま通る。ただし `/workspace/Sanga` は共有の作業コピーで、現在 33 コミット遅れている。入れるなら先に最新の `main` を読める状態にしてからにし、`node_modules/` は `.gitignore` 済みなのでコミット対象にはならない。

### ボックスが作り直されたとき

この環境はときどき新しいマシンに置き換わる。`/workspace` の内容は残りやすいが、`dist` / `build` / `out` / `coverage` / `target` や、`.cache` のようなドット付きのツールキャッシュは消える、と案内されている。

- 既定のブラウザ置き場 `~/.cache/ms-playwright` は、ホーム配下かつ `.cache` なので、**残らない前提**が安全。
- 上で書いた `/workspace/sanga/browser-check` と `/workspace/sanga/pw-browsers`（ドットで始まらない名前）なら、`/workspace` が残る限りは残りやすい。
- それでも作業ディレクトリごと消えることがあるので、**導入コマンドをこの文書か、同じ場所の短いシェルに残し、無くなっていたら同じコマンドを再実行する**。
- Playwright 公式は、CI でブラウザキャッシュを再利用しても、復元時間がダウンロードと同程度になりがちで、Linux の OS 依存はキャッシュできない、としている。再作成後は入れ直しでよい。
- `/workspace/Sanga` の `node_modules` に入れた場合は、クローンの作り直しやリセットで消える。その場合も再実行が必要。

導入そのものは、この調査では行っていない。進めるときは、上記のコマンドを実行し、`PLAYWRIGHT_MODULE` を通して `npm run check:production` と（ローカルサーバーを立てたうえでの）`npm run check:squad:browser` が通るかを確認する。

---

## 出典（実際に開いたもの）

リポジトリ（GitHub `main` / ローカル `origin/main`）:

- `package.json`、`AGENTS.md`、`docs/project-structure.md`、`docs/deploy-policy.md`（「反映後にブラウザで確かめる」）、`docs/site-index.md`
- `tools/check-production-pages.mjs`、`tools/check-squad-layout.mjs`、`tools/measure-tile-offsets.mjs`、`tools/ogp/make-ogp.mjs`、`tools/compose-player-number.js`、`tools/crop-player-numbers.js`、`experiments/stadium-3d/bake/export-scene.mjs`
- `.github/workflows/squad-checks.yml`、`static-checks.yml`、`deploy-production.yml`

公式・npm・リリース:

- https://www.npmjs.com/package/playwright （1.65.1）
- https://github.com/microsoft/playwright/releases/tag/v1.65.1
- https://github.com/microsoft/playwright/releases/tag/v1.62.0
- https://playwright.dev/docs/browsers
- https://playwright.dev/docs/ci
- https://playwright.dev/docs/best-practices
- https://playwright.dev/docs/test-cli
- https://playwright.dev/docs/library
- https://playwright.dev/docs/puppeteer
- https://www.npmjs.com/package/puppeteer
- https://pptr.dev/guides/installation
- https://www.npmjs.com/package/selenium-webdriver
- https://www.selenium.dev/documentation/webdriver/
- https://www.npmjs.com/package/webdriverio
- https://www.npmjs.com/package/cypress
- https://docs.cypress.io/app/get-started/install-cypress
- https://docs.cypress.io/app/references/advanced-installation
- https://docs.cypress.io/app/references/command-line
- https://docs.cypress.io/app/references/trade-offs
- https://docs.cypress.io/app/references/changelog.md
- https://www.npmjs.com/package/jsdom
- https://www.npmjs.com/package/happy-dom
- https://github.com/capricorn86/happy-dom/issues/1416
- https://www.npmjs.com/package/@lhci/cli
- https://raw.githubusercontent.com/GoogleChrome/lighthouse-ci/main/README.md

開こうとして取得できなかったもの:

- https://playwright.dokyumento.jp/ （HTTP 429。日本語翻訳の有無は未確認）
