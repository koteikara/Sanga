# プロジェクト構成

確認基準日: 2026-10-30（そのあとに足した行は、行の中に日付を書いています。最新は 2026-12-05 の Career Path SANGA）

## 公開ページ

| ページ | HTML | 実装 | データ |
| --- | --- | --- | --- |
| 年間スケジュール | `public/sanga202627season.html` | `public/assets/style.css`、`public/assets/topbar.css`、`public/assets/app.js` | `public/data/matches.json`（57件。うち非表示7件） |
| 予想スカッド | `public/squad.html` | `public/assets/squad.css`、`public/assets/topbar.css`、`public/assets/squad-builder.js`、`public/assets/squad-formations.js`、`public/assets/squad-tile-offsets.js` | `public/data/players.json`（45件）、`matches.json` |
| 過密日程カレンダー | `public/calendar.html` | `public/assets/calendar.css`、`public/assets/topbar.css`、`public/assets/calendar.js`、`index-nebula.js`（背景） | `public/data/matches.json`（年間スケジュールと共有） |
| SUPPORTER TIMELINE | `public/timeline.html` | `public/assets/timeline.css`、`public/assets/topbar.css`、`public/assets/timeline.js`、`index-nebula.js`（背景） | `public/data/calendar-events.json`（生成物）、`benefit-tickets.json`、`matches.json` |
| アウェイ遠征ガイド | `public/away.html` | `public/assets/away.css`、`public/assets/topbar.css`、`public/assets/away-guide.js` | `public/data/away-guide.json`、`public/data/hotels/*.json`、`public/data/affiliates.json` |
| ホーム観戦ガイド | `public/home.html`（英語版 `public/home-en.html`、韓国語版 `public/home-ko.html`） | `public/assets/away.css`（共有）、`public/assets/home.css`、`public/assets/topbar.css`、`public/assets/hotel-nights.js`（宿泊日が日程と合うかの判定）、`public/assets/home-guide.js` | `public/data/home-guide.json`（手入力の案内）、`home-guide.{en,ko}.json`（訳の重ね書き）、`matches.json`、`hotel-index.json`、`public/data/hotels/*.json`、`affiliates.json` |
| 入口ページ | `public/index.html` | `public/assets/index.css`、`index-page.js`、`index-nebula.js`、`index-motion.js` | `public/data/tools.json`（13件。現役8、サポーター仲間のツール＝外部サイト3、過去2。2026-12-06時点） |
| Career Path SANGA（サンガ選手の経歴クイズ） | `public/career-quiz.html` | `public/assets/career-quiz.css`、`public/assets/topbar.css`、`public/assets/career-quiz-core.js`（規則）、`public/assets/career-quiz-share-image.js`（結果の画像。ブラウザの中で描く）、`public/assets/career-quiz.js`（画面）、`public/assets/quiz-events.js`（計測）、`dm-serif-display-latin.woff2`（題。Timeline と共有）、`index-nebula.js`（背景） | `public/data/career-quiz.json`（316人）。入口ページのカード・sitemap・OGP に載せている（2026-12-05作成。2026-12-06 に入口に載せ、`noindex` を外した。`docs/career-quiz.md`、見た目は `docs/design/career-sanga-DESIGN.md`） |
| プライバシーポリシー | `public/privacy.html` | `public/assets/privacy.css`、`public/assets/topbar.css` | なし（文面はHTMLに直接書く。お問い合わせ（Google フォーム）のリンク先は `tools/site-links.json` から生成。入口ページの ABOUT とフッターからリンクし、カードにはしない。2026-12-05作成。`docs/site-index.md`「お問い合わせとプライバシーポリシー」） |

## ディレクトリ

### `public/`

本番公開物の正本です。日程・選手・ホテル索引JSON、CSS、JavaScript、ロゴ、背番号タイル、静的配置した `modern-screenshot` を含みます。`hotel-index.json` は2026-12-10時点で33試合分あり、アウェイ遠征ガイドとホーム観戦ガイドがホテル候補を表示します（日程ページには出しません）。

`public/googled046798270e9dd53.html` は Google Search Console の所有権確認用です。中身を変えたり消したりしないでください。消すと確認が外れます。

`public/assets/topbar.css` は入口ページ以外の公開ページが共通で読むトップバーです。各ページから
`index.html` へ戻る導線をここにまとめています。画面には固定せず、スクロールで流れて消えます。
仕様と、ページごとの `body` の違いを吸収する指定は
`docs/site-index.md` の「公開ページ共通のトップバー」を正とします。

`public/assets/career-quiz-core.js` は、Career Path SANGA（サンガ選手の経歴クイズ）の規則（出題の対象、枠、四択、得点、シェア文、偏差値の計算）です。
画面から切り離した関数の集まりで、クイズのページ `public/career-quiz.html` と、その画面のコード `public/assets/career-quiz.js` が読みます。
`public/assets/career-quiz-share-image.js` は、クイズの結果を `<canvas>` で 1200×630（OGP 画像と同じ大きさ・紫の地）の PNG にする部品（`window.CareerQuizShareImage.render`）です。ブラウザの中だけで描き、どこへも送りません（2026-12-05。2026-12-06 に作り直した）。
2026-12-06 から、入口の現役のカードと sitemap に載せています（`noindex` を外した）。仕様は `docs/career-quiz.md` です。

同梱のフォントは `public/assets/dm-serif-display-latin.woff2`（DM Serif Display、SIL OFL 1.1、全文は `dm-serif-display-OFL.txt`）だけです。SUPPORTER TIMELINE の題と、Career Path SANGA の題が読みます。
2026-12-05 にクイズ用に置いた `public/assets/fonts/`（Shippori Mincho・JetBrains Mono）は、2026-12-06 に書体を Timeline にそろえたときに削除しました。取得元は `THIRD_PARTY_NOTICES.md` の「フォント」です。

`public/assets/quiz-events.js` は、クイズの計測の送信ヘルパー（`window.SangaQuizEvents`）です。本番のホストでだけ `sendBeacon` で
`workers/quiz-events/` の受け口へ送ります。読んでよいのはクイズのページ（`career-quiz.html`）だけで、いま読むのもそのページだけです（2026-12-05時点）。
仕様は `docs/quiz-events.md` です。

現行2ページのほかに、2025シーズンの日程ページ、スライドページ、求譲ツールなど過去に公開したページも含みます。全体像と各ページの位置づけは `docs/production-inventory-audit.md` を参照してください。`public/experiments/` は本番アップロードの対象外で、GitHub Pagesでのみ参照できます。

### `tools/`

- 日程生成・検証: `generate-matches-from-csv.js`、`validate-matches.js`、`validate-generated-matches.js`、`validate-app-contract.js`
- 選手生成・検証: `generate-players-from-csv.js`、`validate-players.js`
- Career Path SANGA（経歴クイズ）のデータ: `validate-career-quiz.js`（公開データ `career-quiz.json` の形、出題できる条件、件数、URL や内部メモが混ざっていないことを確かめる。`check:data` から呼ぶ。生成スクリプトはリポジトリに置かない。`docs/career-quiz.md`）
- Career Path SANGA（経歴クイズ）の規則: `check-career-quiz-core.mjs`（`public/assets/career-quiz-core.js` のテスト。Node 標準の `node:test` と `vm` で、作り物の選手を使って得点表・枠・四択・Wikipedia のみの注記・シェア文・偏差値を確かめ、実データでも 16 通りを遊び切る（データが無ければ失敗）。`check:career-quiz` から呼ぶ。`docs/career-quiz.md`）
- Career Path SANGA（経歴クイズ）の書体: `check-career-quiz-fonts.mjs`（`career-quiz.css` の `@font-face` が DM Serif Display の 1 つだけで、使うのは題だけ、消した書体（Shippori・JetBrains）や外部の書体が無い、題と `CareerQuizCore.NAME` が ASCII、結果の画像が DM Serif で描くのはタイトルの 1 か所だけ、を確かめる。`check:career-quiz` から呼ぶ。2026-12-06 に書き直し。`docs/career-quiz.md`「フォント」）
- クイズの計測: `check-quiz-events-client.mjs`（`public/assets/quiz-events.js` のテスト。`vm` に `location` と `navigator` を差し替えて読み、本番ホスト以外で送らないこと、本文、重複除外を確かめる。値の候補と上限が受け口の `workers/quiz-events/src/schema.js` と同じかも、ヘルパーのソースを読んで比べる。`check:workers` から呼ぶ。`docs/quiz-events.md`）
- スカッド: `check-squad-layout.mjs`、背番号画像加工ツール
- 公開アセット: `check-static-assets.mjs`（CSS波括弧数、HTMLのCSS/JS参照、入口ページの事前出力カードと `tools.json` の突き合わせ、Google の配信元からの読み込みが無いこと、HTML に `［未定` が残っていないこと、`quiz-events.js` を読むのがクイズのページだけであること、版数の突き合わせ）、`asset-versions.mjs`（CSS/JS/JSON/画像の `?v=` を内容ハッシュで生成・検証。`--check` で検出、引数なしで書き換え）、`build-seo.mjs`（入口ページのカード、`sitemap.xml`（`lastmod` 付き。記録は `tools/seo-lastmod.json`）/ `robots.txt`、各ページの OGP・canonical、お問い合わせのリンクの `href`（正本は `tools/site-links.json`）を生成。`--check` で検出。URL が未設定か形が違えば落ちる）、`ogp/make-ogp.mjs`（ページ別OGP画像の生成。Playwright必須）
- タイムライン: `generate-calendar-events.js`（チケット販売CSVと `matches.json` から `calendar-events` を生成）、`validate-calendar-events.js`
- チケット販売スケジュール: `fetch-ticket-sales.js`（公式ページを取得。取得間隔は既定で24時間以上。2026-10-30から取得先は `https://www.sanga-fc.jp/ticket/schedule`（旧取得先の案内記事が404になったため戻した）。`www.sanga-fc.jp` が中間証明書を送らないため、ワークフローは `tools/certs/cybertrust-japan-sureserver-ca-g4.pem` を `NODE_EXTRA_CA_CERTS` で読む）、`parse-ticket-sales.js`（HTMLの表→CSV。列構成は `docs/sheets/ticket-sales.2026-08-28.csv` と同じ。画像だけの案内はCSVにしない）。日次ワークフローは `PAUSE_OFFICIAL_SANGA_FETCH=true` のあいだ、この取得と解析を実行しない（既存CSVは残す）。2026-10-27から停止し、2026-11-06に `false` で再開した。回帰確認用の作り物の入力は `tools/fixtures/`
- ホーム戦の販売日時（Jリーグチケット、2026-10-15から）: `parse-away-tickets.js --section home`（ホーム節→`docs/sheets/home-tickets.current.csv`）、`fetch-away-sales.js --input docs/sheets/home-tickets.current.csv --out tmp/home-perform`、`parse-home-sales.js`（→`docs/sheets/home-sales.current.csv`）、`docs/sheets/home-sales.manual.csv`（Jリーグチケットに載らない大会の手入力。`--home-sales-manual`。日次取り込みは書き換えない）、`check-home-sales-merge.js`（`generate-calendar-events.js --home-sales` と `--home-sales-manual` の上書きの決まりを確かめる）
- 文書生成: `generate-dom-inventory.mjs`（`docs/dom-inventory.md` を実装から生成、`--check` で差分検出）
- ホテル・アウェイ遠征ガイド・ホーム観戦ガイド: `tools/hotels/`（楽天トラベルAPIからホテル候補を取得。`--all-home` でサンガスタジアムのホーム戦も）、`validate-hotels.js`、`generate-away-guide.js`（`matches.json`・`stadiums.json`・`docs/sheets/away-transport.csv`・`hotel-index.json`・`hotels/*.json` から `away-guide.json` を生成。宿泊日が日程と合わない試合はホテルのパスを空にする。`--check` で差分検出）、`check-hotel-nights.mjs`（宿泊日の判定 `public/assets/hotel-nights.js` の確認）、`validate-stadiums.js`（`home-guide.json` の検証も含む）
- 本番からの取り込み: `fetch-production-files.mjs`、`ftp-client.mjs`（読み取り専用。手順は `docs/production-import.md`）、`check-import-tools.mjs`（検証用FTPサーバーを立てて動作確認）
- 自動マージの安全柵と本番との照合: `tools/guardrail/`（`check-pr.mjs` が PR の変更を GitHub API で読んで判定、規則は `rules.mjs`・しきい値は `config.json`、`verify-production.mjs` が本番の公開ファイルを `main` と sha256 で照合、`alert.mjs` が失敗・停止を Issue で知らせる、`check-pinned-actions.mjs` が外部の Action のハッシュ固定を確かめる、自己テストは `check-guardrail.mjs`。説明は `docs/deploy-policy.md`）

### `workers/`

Cloudflare Workers のコードです。いまは `workers/quiz-events/`（Worker 名 `sanga-quiz-events`。クイズの回答とシェアボタンの押下を Workers Analytics Engine に数える受け口）だけです。
`public/` の外なので、本番サーバーにも GitHub Pages にも上がりません。依存（`wrangler`）は Worker ごとの `package.json` に置きます。
デプロイは GitHub Actions の `deploy-quiz-events-worker.yml` が、main への push で `workers/quiz-events/` が変わったとき（PR のマージを含む）に行います（2026-12-06 の決定。それまでは手元から。2026-12-05にデプロイ済みで、初回は同じ本体を Cloudflare API で上げた）。
置き場所と手順は `docs/workers.md`、受けるイベントと集計は `docs/quiz-events.md` です。

### ルート直下 `package.json`

検証コマンドの集約先です。依存パッケージは持たず、`tools/` 配下のスクリプトを `npm run check` 系にまとめています。手元とGitHub Actionsが同じスクリプトを実行します。

### `experiments/`

公開前のデザインと操作検証です。画像生成、スカッド、入口ページ、ベンチ強調、SUPPORTER TIMELINE（`experiments/supporter-timeline/`）、求・譲 投稿ツール（`experiments/trade-post/`）、サンガスタジアム 座席ビュー（`experiments/stadium-3d/`）が入っています。公開物の正本ではありません。`public/` には置かないため、GitHub Pagesにも本番サーバーにも公開されません。以前は `public/experiments/` に複製がありましたが、内容がずれていたうえ本番で公開されていたため削除しました。経緯は `docs/production-inventory-audit.md` を参照してください。

### `docs/`

仕様、運用、チェックリスト、調査、作業記録です。`docs/dom-inventory.md` は実装から自動生成する一覧で、手で編集しません。必読順と更新条件は `docs/documentation-policy.md` を参照してください。出典と権利状態は `docs/source-and-license.md`、第三者製ソフトウェアは `THIRD_PARTY_NOTICES.md` を正とします。完了済み計画と過去の作業記録は `docs/archive/` に置き、通常の必読対象から外します。

## データと保存

| 対象 | 正本・保存先 | 注意 |
| --- | --- | --- |
| 日程 | `public/data/matches.json` | 57件（うち `is_visible: false` 7件）。IDはLocalStorage状態と関係する |
| 選手 | `public/data/players.json` | 45件（マスコット2件を含む。2026-12-23時点） |
| Career Path SANGA（経歴クイズ）の選手データ | `public/data/career-quiz.json` | 316人（2026/2027シーズンのチーム45、OB271。全員に国籍と京都での在籍年度（最初と最後）あり。データの基準日 2026-12-06。2026-12-23 に真瀬拓海を足した）。もとのCSVはリポジトリに置かず、JSONだけを作り直して入れる。読むのはクイズのページ `career-quiz.html`（2026-12-05時点）。`docs/career-quiz.md` |
| チケット販売スケジュール | `docs/sheets/ticket-sales.current.csv` | 124行。公式サイトからの取得は2026-10-27から停止し、2026-11-06に `PAUSE_OFFICIAL_SANGA_FETCH: 'false'` で再開（再開後最初の日次実行までは前回のCSVのまま）。Jリーグチケット側は `ticket-sales-sync.yml` が1日1回更新する |
| 販売スケジュールの確認日 | `docs/sheets/ticket-sales.checked-on.txt` | `YYYY-MM-DD` の1行。公式の販売スケジュールを解析できた日に `ticket-sales-sync.yml` が毎晩書く。公開ページの確認日はこれとCSVの日付の新しいほう（2026-12-14から） |
| 初期CSV | `docs/sheets/schedule.initial.csv` | 2026-06-22時点の49件スナップショット |
| 日程個人状態 | LocalStorage | 既存キー・保存形式を維持する |
| スカッド保存 | LocalStorage | 新`squad`形式を保存し、旧`bench`形式を読み込む |
| ホテル索引 | `public/data/hotel-index.json` | 2026-12-10時点33試合分（`meta.updated_at` 2026-11-30 18:23）。`hotels-sync.yml` が週1回取り直し、下書きPRで出す |
| 会場 | `public/data/stadiums.json` | 18会場。座標は概算。最寄り駅は `docs/sheets/away-transport.csv` |
| ホーム観戦ガイドの案内 | `public/data/home-guide.json` | 行き方・散策・そばの宿2軒・宿の検索区域を手で書く。2026-10-16作成 |
| ホーム観戦ガイドの訳 | `public/data/home-guide.en.json`、`public/data/home-guide.ko.json` | 英語版・韓国語版の文言と、`home-guide.json` に重ねる訳。2026-10-28作成 |

## GitHub Actions

| ワークフロー | 目的 | 実行 |
| --- | --- | --- |
| `static-checks.yml` | 日程、ホテル、選手、年間スケジュールJS等の静的検証 | PR、`main` push |
| `pages.yml` | `public/` をGitHub Pagesへ配置 | `main` push、手動 |
| `deploy-production.yml` | `public/` を本番へ配置 | `DEPLOY`確認付き手動 |
| `deploy-quiz-events-worker.yml` | クイズの計測の受け口（Cloudflare Worker `sanga-quiz-events`）を `npm run check:workers` のあと `wrangler deploy` で出す。secret はリポジトリの `CLOUDFLARE_API_TOKEN`・`CLOUDFLARE_ACCOUNT_ID`（`docs/workers.md`） | `main` push（`workers/quiz-events/` が変わったとき）、手動（`main` のみ） |
| `hotels-sync.yml` | 国内アウェイ戦とサンガスタジアムのホーム戦の前泊・当日泊ホテル候補を楽天トラベルAPIから取り直し、差分があれば下書きPRを作る | 毎週月曜10:00 JST、手動 |
| `ticket-sales-sync.yml` | Jリーグチケットのホーム掲載・販売日時とアウェイ席を取り込み、差分があれば下書きPRを作る。公式サイト（sanga-fc.jp）の販売スケジュールと公式の案内も取り込む（2026-11-06再開。`PAUSE_OFFICIAL_SANGA_FETCH` を `true` にすると停止し、失敗に数えない）。Jリーグチケットに発売予定が1件も無い日は、アウェイ・ホームのCSVを前回の値のまま残して成功にする（2026-12-21）。古い取り込みPRは閉じて1本にし、滞ればIssue（ラベル `sync-stall`）で知らせる | 毎日22:00 JST、手動 |

Static Checksと本番デプロイは、再利用可能な `squad-checks.yml` を通して、スカッド用JavaScript構文、選手JSON、静的契約、Chromiumレイアウトを共通検証します。レイアウト検証は幅320px・375px・420px、控え0人・5人・9人・12人、17フォーメーション、8スタイルを対象にします。

## 現在の検証

検証コマンドは `package.json` に集約し、GitHub Actionsからも同じスクリプトを呼びます。

```bash
npm run check
```

個別に実行する場合は `npm run check:static`（日程ページ）、`npm run check:squad`（予想スカッド）、
`npm run check:timeline`（SUPPORTER TIMELINEの生成物と内容。チケット販売スケジュールの解析 `check:ticket-sales` を含む）、
`npm run check:career-quiz`（Career Path SANGA（経歴クイズ）の規則と、書体の決まり。`check:static` からも呼ぶ）、
`npm run check:workers`（クイズの計測の受け口 `workers/quiz-events/` と送信ヘルパー。`check:static` からも呼ぶ。`wrangler` は要らない）を使います。
実体は `tools/` 配下の検証スクリプトで、追加の依存はありません。

Playwrightを利用できる環境では、ローカルサーバーを起動して次も実行します。

```bash
npm run check:squad:browser
```

GitHub Actionsでは `npm run check:squad:browser` まで自動実行します。iPhone Safariを含むUI確認は対象別ブラウザチェックリストで確認します。

## 特に注意する範囲

- 日程・選手の事実情報とID。
- LocalStorageキー・保存形式。
- 年間スケジュールのDOMフックとCSS上書き。
- スカッドの保存形式、配置計算、iOS Safariの画像生成制約。
- 公開HTML・JavaScript・公開JSONのキャッシュ用バージョンクエリ（`tools/asset-versions.mjs` が内容ハッシュから生成）。
- `public/` 全体をアップロードする本番デプロイ。

## 次の構成改善

1. 公開中のロゴと背番号加工物について、利用許諾の確認または独自表現への差し替え方針を決める。
2. スカッド検証の実行時間と失敗傾向を運用後に確認し、必要なら対象の分割やキャッシュを検討する。
