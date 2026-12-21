---
project: Sanga
repository: https://github.com/koteikara/Sanga
status: active
updated: 2026-12-21
knowledge_mocs:
  - AI・自動化
  - UI・デザイン
  - 開発・トラブルシューティング
---

# プロジェクト概要

京都サンガF.C.のサポーター向けに、非公式のWebツールを公開するプロジェクトです。年間スケジュールの確認と参戦予定の保存、予想スカッド画像の作成、チケット販売開始とキックオフを時系列で並べるSUPPORTER TIMELINE、過密日程カレンダー、求・譲投稿フォーマット、アウェイ遠征ガイド、ホーム観戦ガイド（サンガスタジアムへの行き方・散策・亀岡の宿。英語版・韓国語版あり）を提供します。英語版と韓国語版の冒頭には、クラブの英語チケット案内に加え、チケットぴあの英語購入ページ（https://quick.pia.jp/kyotosanga_en/ ）と J.LEAGUE の訪日客向けチケット案内（https://www.jleague.jp/en/special/clubtickets-lp/ ）へのリンクがあります（2026-11-16確認。アフィリエイトではない）。すべてスマートフォンでの利用を最優先し、個人の状態はLocalStorageにだけ保存します。Jリーグチケットの販売情報は、GitHub Actionsが1日1回だけ読み取り、差分をPRとして提案します。公式サイト（sanga-fc.jp）のチケット販売スケジュールとニュース一覧の取得は、2026-10-27から一時停止し、2026-11-06に `PAUSE_OFFICIAL_SANGA_FETCH: 'false'` で再開しました。止めるときは同じ変数を `true` にします。

## 現在の技術構成

| 分類 | 技術 | 用途 | 根拠となるファイル |
| --- | --- | --- | --- |
| 言語 | HTML / CSS / JavaScript（ES Modules、ビルドなし） | 公開ページと検証スクリプト | `public/*.html`、`public/assets/*.js`、`tools/*.js`、`tools/*.mjs` |
| 言語 | Python 3 | アウェイ遠征ガイドのホテル候補を楽天トラベルAPIから取得する | `tools/hotels/*.py`、`tools/hotels/requirements.txt` |
| 言語 | Python 3 + PyMuPDF（AGPL-3.0、同梱せず手元の仮想環境に入れる） | スタジアム座席図PDFから座席配置 `layout.json` を作る開発用ツール。画面とCIからは使わない | `experiments/stadium-3d/extract/`、`THIRD_PARTY_NOTICES.md` |
| 開発ツール | Blender 4.2（`bpy`、GPL-3.0）+ glTF Transform（MIT）、同梱せず | 座席ビューの構造物に陰影を焼き付けた GLB を作る。画面は URL に `?baked` を付けたときだけ読む | `experiments/stadium-3d/bake/`、`experiments/stadium-3d/baked/`、`THIRD_PARTY_NOTICES.md` |
| ランタイム | Node.js 24 | 検証・生成スクリプトの実行。ルートはnpm依存なし（Workerの手元実行・デプロイ用の `wrangler` だけ `workers/quiz-events/` の開発依存。入れるのは手元とデプロイのワークフローだけ） | `package.json`（`dependencies` なし、lockファイルなし）、`workers/quiz-events/package.json`、`.github/workflows/*.yml` の `node-version: '24'`（`check-latest: true`） |
| フレームワーク | なし（素のDOM操作） | 公開ページはフレームワーク・バンドラを使わない | `public/assets/app.js`、`public/assets/squad-builder.js` |
| UI | 自作CSS、共通トップバー、同梱フォント DM Serif Display（SUPPORTER TIMELINE の題と、Career Path SANGA の題。2026-12-06 からクイズもこれだけを読み、Shippori Mincho・JetBrains Mono は削除） | 公開ページの見た目 | `public/assets/style.css`、`public/assets/topbar.css`、`public/assets/dm-serif-display-latin.woff2` |
| UI | modern-screenshot 4.6.5（MIT、静的同梱） | スカッド・日程のPNG生成 | `public/assets/vendor/modern-screenshot/`、`THIRD_PARTY_NOTICES.md` |
| UI | three.js 0.170.0（MIT、jsDelivrから読込、同梱なし） | サンガスタジアム 座席ビューの3D（プロトタイプのみ。`public/` からは読まない） | `experiments/stadium-3d/prototype.html`、`THIRD_PARTY_NOTICES.md` |
| データ保存 | 静的JSON（公開データの正本） | 日程57件（うち非表示7件）、選手44件、ツール一覧、タイムライン用イベント、Career Path SANGA（経歴クイズ）の選手データ315件 | `public/data/matches.json`、`public/data/players.json`、`public/data/tools.json`、`public/data/calendar-events.json`（生成物）、`public/data/career-quiz.json`（リポジトリ外のCSVから作る） |
| データ保存 | CSV（運用データ・取り込み結果） | チケット販売、アウェイ席、ニュースの現在値と履歴スナップショット | `docs/sheets/*.csv` |
| データ保存 | ブラウザLocalStorage | 参戦予定、表示設定、スカッド保存など個人状態 | `public/assets/app.js`、`public/assets/squad-builder.js`、`docs/personalization.md` |
| 外部サービス | 京都サンガF.C.公式サイト（読み取りのみ） | チケット販売スケジュール、ニュース一覧・記事の取得。2026-10-27から一時停止し、2026-11-06に再開（`PAUSE_OFFICIAL_SANGA_FETCH=false`）。`true` で再び止められる | `tools/fetch-ticket-sales.js`、`tools/fetch-news-list.js`、`tools/fetch-news-articles.js`、`.github/workflows/ticket-sales-sync.yml` |
| 外部サービス | Jリーグチケット（読み取りのみ） | アウェイ席の販売状態と発売日時の取得。2026-10-15からホーム戦の販売段階の開始日時も読み、更新できなくなった公式の販売スケジュールを補う | `tools/fetch-away-tickets.js`、`tools/fetch-away-sales.js`、`tools/parse-home-sales.js` |
| 外部サービス | Cloudflare Web Analytics | Cookieなしのアクセス解析。2026-10-15にトークンを設定。本番以外のホストでは送らない | `public/assets/analytics.js` |
| 外部サービス | Cloudflare Workers Analytics Engine（クイズの回答・シェアボタン押下の数だけ） | 受け口の Worker `sanga-quiz-events`（`https://sanga-quiz-events.koteikara.workers.dev`）がデータセット `sanga_quiz_events` に1行ずつ書く。Cookie・ID・IP などは送らない。2026-12-05にデプロイ済み（2026-12-06 に GitHub Actions から出し直した）。送信ヘルパーを読むのはクイズのページ `career-quiz.html` だけ（2026-12-06 14:26 JST にサイトの本番へデプロイ済み）。デプロイは GitHub Actions の `deploy-quiz-events-worker.yml` が、main への push で `workers/quiz-events/` が変わったときに `wrangler deploy` で行う（2026-12-06 の決定。secret はリポジトリの `CLOUDFLARE_API_TOKEN`・`CLOUDFLARE_ACCOUNT_ID`。それまでは手元から。初回は同じ本体を Cloudflare API で上げた） | `workers/quiz-events/`、`public/assets/quiz-events.js`、`docs/quiz-events.md`、`docs/workers.md` |
| 外部サービス | Google フォーム（リンクだけ） | お問い合わせの受付。サイトからはリンクするだけで、スクリプトも埋め込みも読まない。回答は Google に保存され、運営用 Google アカウントで見る | `tools/site-links.json`、`public/index.html`、`public/privacy.html` |
| 外部サービス | 楽天トラベルAPI（VacantHotelSearch） | アウェイ遠征ガイドとホーム観戦ガイドの前泊・当日泊ホテル候補。週1回 `hotels-sync.yml` が取得して下書きPRを作る。認証情報は GitHub Secrets（`RAKUTEN_APP_ID` / `RAKUTEN_AFFILIATE_ID` / `RAKUTEN_ACCESS_KEY`）、許可サイトの判定に Origin ヘッダー（既定は本番ドメイン）を送る | `tools/hotels/rakuten_client.py`、`tools/hotels/build_match_hotels.py`、`.github/workflows/hotels-sync.yml`、`docs/hotels-operation-flow.md` |
| 外部サービス | A8.net（アフィリエイト） | アウェイ遠征ガイドのバス（エアトリ）・宿（じゃらん）と、ホーム観戦ガイドの駐車場（特P、2026-10-16）の提携リンクと計測ピクセル。ホストは検証で px.a8.net / www*.a8.net に制限 | `public/data/affiliates.json`、`tools/validate-stadiums.js` |
| 配信 | iCalendar フィード | タイムラインのカレンダー購読 | `public/timeline.ics`、`public/timeline-events.ics`、`tools/build-ics-feed.js` |
| インフラ・配信 | スターレンタルサーバー（FTP） | 本番公開先。マージ後にワークフローが自動で（手動実行も可）`public/` だけを同期 | `.github/workflows/deploy-production.yml`（SamKirkland/FTP-Deploy-Action v4.4.0）、`docs/deploy-policy.md` |
| インフラ・配信 | GitHub Pages | 本番反映前の確認環境。`public/` と `experiments/` を配置 | `.github/workflows/pages.yml` |
| CI | GitHub Actions | 静的検証、スカッドのChromium検証、日次データ取り込み、本番からの取り込み | `.github/workflows/static-checks.yml`、`squad-checks.yml`、`ticket-sales-sync.yml`、`import-production-files.yml` |
| テスト | 自作Node.jsスクリプト（`node --check` と検証ツール） | JS構文、データ契約、公開アセット参照、版数、生成物の一致 | `package.json` の `check:*`、`tools/validate-*.js`、`tools/check-*.mjs` |
| テスト | Playwright 1.62.0 + Chromium（CIで都度インストール） | スカッドの実ブラウザレイアウト検証 | `.github/workflows/squad-checks.yml`、`tools/check-squad-layout.mjs` |
| テスト | 検証用FTPサーバー | 本番取り込みスクリプトの動作確認 | `tools/check-import-tools.mjs` |
| テスト | Node.js 標準の `node:test` と `vm`（追加の依存なし） | Career Path SANGA（経歴クイズ）の規則を、作り物の選手と実データで確かめる。クイズの計測の受け口と送信ヘルパーも、`wrangler` なしで確かめる | `tools/check-career-quiz-core.mjs`、`package.json` の `check:career-quiz`、`workers/quiz-events/test/`、`tools/check-quiz-events-client.mjs`、`package.json` の `check:workers` |
| 開発ツール | `tools/asset-versions.mjs` | CSS/JS/JSON/画像の `?v=` を内容ハッシュで揃える | `package.json` の `fix:asset-versions` |
| 開発ツール | `tools/generate-dom-inventory.mjs` | DOMフック一覧 `docs/dom-inventory.md` を実装から生成 | `package.json` の `docs:dom-inventory` |
| 開発ツール | Claude Code スキル humanizer-ja | 公開ページの日本語文言の推敲 | `.claude/skills/humanizer-ja/` |

Lint、フォーマッター、TypeScript、バンドラは使われていません。空白エラーは `git diff --check` でCIが確認します。

## アーキテクチャ

静的サイトと、それを支えるNode.jsスクリプト群、GitHub Actionsの三層です。

- **公開ページ（`public/`）**: 各HTMLが `public/assets/` のCSS/JSを読み、`public/data/` のJSONを `fetch` して描画します。サーバー側の処理はありません。個人状態はLocalStorageに保存し、公開JSONへは含めません。
- **データ生成（`tools/`）**: スプレッドシート由来のCSVから日程・選手JSONを生成します。公式サイトとJリーグチケットから取得したHTMLをCSVに解析し、`generate-calendar-events.js` が `matches.json` と合わせて `calendar-events.json` とICSフィードを組み立てます。
- **自動化（`.github/workflows/`）**: `ticket-sales-sync.yml` が毎日22:00 JSTに取得・解析・生成・検証を行い、差分があればドラフトPRを作ります。公式サイト（sanga-fc.jp）の販売スケジュールと公式の案内は、`PAUSE_OFFICIAL_SANGA_FETCH` が `true` のあいだ取得しません（既存CSVは残し、失敗に数えない）。2026-10-27から停止し、2026-11-06に `false` で再開しました。Jリーグチケットのホーム掲載・販売日時・アウェイ席はこの値に従いません。手で確かめるアウェイ戦はIssue1本を書き換えて知らせます。取り込みPRは常に1本だけにし、未マージが3日続くか取得が2回続けて失敗したら、別のIssue1本でメンション付きで知らせます。停止中の公式取得は、この連続失敗には入りません。Jリーグチケットのクラブページに発売予定が1件も無い日（題がクラブのページで「発売予定のチケットはありません」の一文がある日）は、取得を成功とし、アウェイ・ホームの4つのCSVを前回の値のまま残します（2026-12-21）。この日も連続失敗には入りません。`static-checks.yml` がPRごとに `npm run check:static` と、文書以外の変更時にスカッドのChromium検証を走らせます。`auto-merge-guardrail.yml` が PR ごとに安全柵（`tools/guardrail/`）で変更を判定し、中身がデータだけの PR と小さいコード変更（10ファイル・300行以内）なら自動マージ（merge commit）を有効にし、大きいコード変更やワークフロー・シークレット・大きな削除・外部送信などに当たれば `needs-kou-approval` で止めます（2026-12-19から、12-20 にデジタル庁のガイドブックに合わせて見直し）。外部の Action はコミットハッシュで固定しています。取り込み PR は Kou の細粒度トークン `SANGA_AUTOMATION_TOKEN` で作ります（`github-actions[bot]` の PR は承認まで CI が動かないため）。
- **配信**: `main` へのpushでGitHub Pagesへ確認用に配置し、本番は `main` の Static Checks が成功したあと `deploy-production.yml` が自動で反映します（本番と食い違うときだけ。`DEPLOY` 入力付きの手動実行も可）。デプロイ前に本番ファイルを暗号化して退避し、`public/` だけをFTPで差分同期し、最後に本番の公開ファイルを `main` と sha256 で照合します。失敗・停止のときだけ `automation-alert` の Issue で知らせます。

```mermaid
flowchart LR
  Official[公式サイト / Jリーグチケット] -->|fetch-*.js| CSV[docs/sheets/*.current.csv]
  Sheet[スプレッドシートCSV] -->|generate-*-from-csv.js| JSON[public/data/*.json]
  CSV -->|generate-calendar-events.js| JSON
  JSON --> Pages[public/*.html + assets]
  Pages -->|LocalStorage| Browser[利用者のブラウザ]
  Pages -->|pages.yml| GHPages[GitHub Pages 確認]
  Pages -->|deploy-production.yml 自動・手動| Star[スターレンタルサーバー 本番]
```

## 重要な設計判断

- **依存パッケージを持たない**: `package.json` に `dependencies` がなく、lockファイルもありません（Worker の手元実行・デプロイに使う `wrangler` は `workers/quiz-events/` の中だけに置きます。PR の CI は入れず、入れるのは Worker のデプロイのワークフローだけです）。検証は `node --check` と自作スクリプトで完結させ、手元とCIで同じ `npm run check:*` を呼びます。ワークフローYAMLへ検証コマンドを直接書かない方針です（`AGENTS.md`「基本検証」）。
- **Playwrightはリポジトリに入れず、CIで都度インストール**: `squad-checks.yml` が `npm install --no-save --package-lock=false` で固定版を入れます。手元での実ブラウザ検証は任意です。
- **modern-screenshot をCDNではなく静的同梱**: iOS Safariでの画像生成の安定と、公開物の自己完結のためと読めます。`THIRD_PARTY_NOTICES.md` にライセンス表示を集約しています（同梱に切り替えた理由の記録は未確認）。
- **公式サイトへの負荷を抑える**: `robots.txt` の `Crawl-delay: 10` に従い、1日1回・1リクエスト、ステップ間に `sleep 10` を置きます（`ticket-sales-sync.yml` のコメント、`docs/supporter-timeline-design.md`「公式サイトの利用条件」）。`PAUSE_OFFICIAL_SANGA_FETCH=true` のあいだ、日次ジョブは公式サイトへリクエストを送りません（2026-10-27〜2026-11-06は停止。現在は `false`）。
- **ニュース本文の応募締切は、書いてある年を動かさない**: 年が無い月日だけ、記事の公開日から補う。公開日より前の月日を翌年にするのは、翌年のその日が公開日から45日以内のときだけ。同じ行の期間に年があるときは、その範囲から年を決める。ファンクラブの入会期間（「ご入会」「入会(決済完了)」）は応募の締切にしない（2026-11-17。記事22119が、2026-09-30の入会期限を2027-09-30の応募締切にしていた）。
- **記事から読んだ過ぎた日時は公開しない**: 同期時点（取り込んだCSVの `retrieved_at_jst` の最新。実行時刻ではない）で過ぎた news-times の行は公開JSONに出さず、購読フィードでは墓標（`STATUS:CANCELLED`）のままにする。フィードの `SEQUENCE` は前回のフィードより下げない（2026-11-24。記事22070の締切が、本文の再取得で `CONFIRMED`・版0に戻っていた）。同期時点がどの入力からも決められなければ生成を止め、実行時刻では進めない。記事由来の墓標も試合日+7日で外す（2026-11-24）。
- **無くなった試合は行を消さずに非表示にする**: 勝ち上がり枠が敗退で無くなったら、`matches.json` の行を残して `is_visible: false` にする（2026-12-10、天皇杯 sec42〜sec44）。購読フィードの墓標は UID から試合を引いて「試合日+7日」の期限を決めるので、行を消すと期限が付かず残り続ける（2026-10-06 に行を消したルヴァン杯 sec46〜sec49 がそうなっていたので、2026-12-10 に消す前の行を戻して非表示にした。試合を引けない墓標があると `tools/build-ics-feed.js --check` が失敗する）。年間スケジュール・タイムラインの生成・過密日程カレンダー・予想スカッド・ガイドは `is_visible: false` を出さない。手順は `docs/operation-flow.md`「勝ち上がり枠が無くなったとき」。
- **公式サイトのTLS検証は切らない**: `www.sanga-fc.jp` は葉だけを送る（2026-10-04から取得が `UNABLE_TO_VERIFY_LEAF_SIGNATURE`）。中間証明書 Cybertrust Japan SureServer CA G4 を `tools/certs/cybertrust-japan-sureserver-ca-g4.pem` に置き、`ticket-sales-sync.yml` が `NODE_EXTRA_CA_CERTS` で読む。フィンガープリントは `tools/check-sanga-ca.js` が公開値と突き合わせる。
- **失敗を沈黙させない**: アウェイとホーム戦（Jリーグチケット）の取り込みは `continue-on-error` で本流を止めない一方、最後のステップでジョブを失敗させます。2026-08-31から10日間の失敗に気付けなかった経緯が根拠です。公式サイト（sanga-fc.jp）の販売スケジュールと公式の案内は、サイトが壊れていた2026-10-27〜2026-11-06は取得自体を止めていました（`PAUSE_OFFICIAL_SANGA_FETCH=true`。現在は `false`）。これは失敗の握りつぶしではなく、壊れた取得先へ毎日取りに行かないための停止です。停止中はジョブを赤くせず、Issueの連続失敗にも足しません。`false` に戻したあとの解析失敗は、これまでどおりジョブの失敗になります。
- **データと小さいコード変更は自動マージ・自動の本番反映、大きい変更と危ない変更は承認**（2026-12-19 の Kou の決定、12-20 に見直し。それまでは本番デプロイは手動のみ）: 合否は決まった検査と規則だけで決め、AI の評価だけでは通しません。反映後の照合が通ってはじめて完了（commit status `本番反映`）とします。 安全柵は `pull_request_target` で main 側のスクリプトだけを動かし、PR のコードを実行しません（PR 側から安全柵を外せないように）。自動の反映は `main` からだけ。デプロイ前の暗号化バックアップは変わらず必須です（公開リポジトリのアーティファクトは誰でも取得できるため）。自動でロールバックはしません。
- **Career Path SANGA（経歴クイズ）の選手データは、JSONだけをリポジトリに置く**: もとのCSVには確認状況や出典のメモが入っているので、CSVと生成スクリプトは置きません。出典のURLも公開しません。生成のときにCSV同士を突き合わせ、合わなければJSONを出さない作りにし、リポジトリ側では `tools/validate-career-quiz.js` が公開JSONだけを見て、出題できる条件を計算し直します（2026-12-05、`docs/career-quiz.md`）。予想スカッドの `players.json` や選手画像とは混ぜません。2026-12-06 に足した国籍も同じで、JSON には 2 文字の国コードだけを入れ、何で確かめたかは CSV の列にだけ残します（四択の不正解を日本・外国の区分でそろえるのに使い、画面では答え合わせのときだけ国名で出します）。同じ日に、在籍した年代で対象を選べるようにするため、京都での在籍の最初と最後の年度（`kyotoYears`）も CSV の在籍年度から写しました。
- **Career Path SANGA（経歴クイズ）の規則は、画面から切り離した1本に置く**: 出題の対象、枠、四択、得点、シェア文、偏差値の計算を `public/assets/career-quiz-core.js` にまとめ、画面（DOM）、通信、時計、端末の保存領域には触れさせません。乱数は引数で受け取るので、同じ乱数からは同じ1回ができ、ブラウザなしで `node:test` から確かめられます（2026-12-05、`docs/career-quiz.md`）。画面のコード `public/assets/career-quiz.js` は切り替え・操作・計測の呼び出しだけを持ちます。クイズは利用者の端末に何も保存せず、URL のクエリも読みません。名前は 2026-12-05 に Career Path SANGA に決まりました（計測の識別子とファイル名は `career-quiz` のまま）。
- **Career Path SANGA の見た目は、入口の地に白いカード**: 正本は `docs/design/career-sanga-DESIGN.md`（方向 B-2「白いカードの横並び」。2026-12-05 22:51 JST に、それまでのマニラ紙の資料（方向 B）から変えた）。ページ地は入口と同じ CSS の背景を値ごとコピーし（共有ファイルにしない。入口の読み込みと版数を変えないため）、その上に入口・Timeline と同じ WebGL のネビュラ（`index-nebula.js` をそのまま読む）を進行的強化として足します（2026-12-06）。動きのトグルのボタンは置かず、入口の動きの設定を読むだけです。経歴の枠は縦の一覧で、次に開く行そのものがボタンです（押す前に「当てると 8→7 点」が見えるので、1 回で開く）。四択と点数は画面の下の固定バー（広い画面では右の列）に置き、枠がいくつあっても 4 人の候補が見えるようにします（2026-12-06 の UX 改善。それまでの横のカルーセルと、2 回の操作の「次のヒント」はやめた）。設定はヒント 3 つ（学生時代のみ・プロのみ・学生時代＋プロ）と対象（2026/2027シーズンのチーム・暦に固定した 5 年の年代・全員）で、難易度は置きません。書体は Timeline にそろえ、本文はシステムのゴシック、題「Career Path SANGA」だけ Timeline と同じ自己ホストの DM Serif Display（ラテン部分）です。外部のフォント配信は使いません。決まりどおりかは `tools/check-career-quiz-fonts.mjs` が確かめます（2026-12-06。それまでの明朝のサブセットと等幅は消した）。
- **Career Path SANGA の結果の画像は、ブラウザの中で描く**: `public/assets/career-quiz-share-image.js` が `<canvas>` で PNG を作り、Web Share API で端末の共有に渡します（PC は保存して X を開く）。サーバーへ送らず、外部のライブラリ（html2canvas など）も使いません。大きさと地はサイトの OGP 画像と同じ 1200×630 の紫の地と 2 体のキャラで、白いカードは使いません。題だけ DM Serif Display、ほかは端末のゴシックで描きます（2026-12-06、`docs/career-quiz.md`「結果の画像」）。
- **LocalStorageの互換性を守る**: 既存キー・保存形式を移行方針なしに変えません。スカッドは新 `squad` 形式を保存しつつ旧 `bench` 形式を読みます（`docs/project-structure.md`）。
- **UIを伴う変更は `experiments/` で先に試す**: 公開物の正本は `public/` で、`experiments/` はGitHub Pagesでだけ参照できます（`docs/ui-prototype-workflow.md`）。
- **サンガ色は公式の Primary `#72246C`**: 入口、年間スケジュール、タイムラインの試合と月の帯、観戦ガイド、過密日程のJ1で共有する紫です。出典はJリーグ公式ブランドガイド 2026/27（2026-11-13確認、`docs/source-and-license.md`）。背番号タイルの `#750069`、`--purple-deep` / `--purple-lit`、ネビュラ、ツールごとの別アクセントは別の色として残します。グラデーションの暗側 `#450041` は画面に使っていません。
- **入口ページのカードとSEO用ファイルは生成して置く**: 検索エンジンとJavaScript無効の人にも一覧が見えるよう、`tools/build-seo.mjs` が `tools.json` からカードを `index.html` に書き、`sitemap.xml` / `robots.txt` と各ページの `og:image` / canonical をそろえます。`fix:asset-versions` から呼び、`check:seo` でずれを検出します（`docs/site-index.md`）。
- **入口に載せる外部サイトは別の節に分ける**: 別のサポーターが運営するツールは `tools.json` の `section: "community"` とし、現役のグリッドに混ぜず「サポーター仲間のツール」（`#community`）に出します。「外部サイト」のバッジと運営者のXを付けます。サムネイルは現役と同じく、こちらで公開ページを撮った画面（`alt` は `thumbAlt`）で、相手サイトのロゴやHTMLは入れず、https のURLにクエリを付けません。sitemap には入れません（2026-12-03、`docs/site-index.md`「サポーター仲間のツール」）。
- **アクセス解析はCookieなしで、本番ホストだけ**: Cloudflare Web Analytics を選び、トークン未設定のあいだは送信しない形で入れ物だけ先に置いています（`docs/site-index.md`「アクセス解析」）。
- **クイズの計測は人を追わない決まった値だけ**: クイズの回答とシェアボタンの押下は、Web Analytics とは別に Cloudflare Worker ＋ Workers Analytics Engine で数えます。人ごとの ID・Cookie・IP・ブラウザの種類・国・URL は送らず書かず、`runId` はページを開いてからの回の番号（保存しない）に限ります。受け口は本番オリジンと完全一致する小さな JSON だけを、許可リストで厳しく確かめてから書きます。送信ヘルパーは本番ホストで `sendBeacon` だけを使い、読むのはクイズのページだけです。Worker のデプロイはサイトのデプロイと分けます。2026-12-06 からは、main への push で `workers/quiz-events/` が変わったときに GitHub Actions が出すので、そのフォルダを変える PR のマージが Worker のデプロイになります（それまでは Kou の明示的な OK のあと手元から）。デプロイのあとの確かめの1件の書き込み（`runId` 10000。集計の SQL で除く）にも、別に Kou の OK を取ります（2026-12-05、`docs/quiz-events.md`、`docs/workers.md`）。
- **CSS/JS/JSONのキャッシュ版数は内容ハッシュ**: 生成物と参照の版数ずれで2日続けてCIが落ちた経緯から、`generate:timeline:public` が `fix:asset-versions` まで実行します。`?v=` の付いたJSONは `fetch` の `cache: "no-store"` を使わない（版数がキャッシュキーになる）。版数の無い `data/hotels/*.json` はこれまでどおり `no-store`。各ページは読むJSONを `<link rel="preload" as="fetch" crossorigin="anonymous">` で先に取り、JSの `fetch`（既定の `same-origin`）と二重に取らない。
- **空の箱で下を押さない**: 年間スケジュール、タイムライン、アウェイ／ホーム観戦ガイド、予想スカッドは、JSがJSONを描くまで箱が空で、注記やフッターが一度に下がっていた。描画後の高さに近い `min-height` を `:empty` か `.is-loading` に置き、中身が入ったら外す（2026-10-27、Chromiumで測った値。試合数や開いている月が変わるとずれる）。日程ページは、カードが無いあいだ「該当する試合はありません」を出さない。
- **公開ページの日本語は humanizer-ja で推敲**: 書く人や道具が変わっても同じ基準で読めるよう、スキルをリポジトリ内に置いています（`.claude/skills/humanizer-ja/README.md`）。
- **フレームワークを使わない理由**: 理由未確認。実装上はビルド不要で `public/` をそのまま配置できる利点があります。

## 実行と検証

- **開発環境の起動**: ビルドは不要です。`python3 -m http.server 8123 --directory public` のような静的サーバーで `public/` を配信して確認します（CIと同じ方法）。
- **テスト**:

```bash
npm run check            # check:static と check:squad
npm run check:static     # 日程ページ、タイムライン生成物、公開アセット、取り込みスクリプト
npm run check:squad      # 予想スカッドの構文・データ・静的契約
npm run check:timeline   # チケット販売・アウェイ・ニュース解析と calendar-events
npm run check:career-quiz   # Career Path SANGA（経歴クイズ）の規則（check:static からも呼ぶ）
npm run check:workers       # クイズの計測の受け口と送信ヘルパー（check:static からも呼ぶ。wrangler 不要）
BASE_URL=http://127.0.0.1:8123/squad.html npm run check:squad:browser   # Playwright必須
```

- **生成**: `npm run generate:timeline:public`（`calendar-events.json`、ICS、版数を更新）、`npm run docs:dom-inventory`、`npm run fix:asset-versions`（版数のあと `generate:seo` も実行）、`npm run generate:seo`（入口のカード、sitemap、robots、OGP・canonical）、`node tools/ogp/make-ogp.mjs`（ページ別OGP画像。Playwright必須）。
- **ビルド**: なし。`public/` が配信物そのものです。
- **デプロイ**: `main` へのpushでGitHub Pagesへ自動配置。本番は、PR が CI と安全柵を通って自動マージされたあと GitHub Actions「本番サーバーデプロイ」が自動で反映します（`docs/deploy-policy.md`）。手で `confirm=DEPLOY` で流すのは明示的な指示がある場合だけです。クイズの計測 Worker は、main への push で `workers/quiz-events/` が変わったときに GitHub Actions「クイズの計測 Worker のデプロイ」が出します（2026-12-06から）。
- **必要な環境変数名（GitHub Secrets）**: `STAR_SERVER_HOST`、`STAR_SERVER_USER`、`STAR_SERVER_PASSWORD`、`STAR_SERVER_PROTOCOL`、`STAR_SERVER_PORT`、`STAR_SERVER_REMOTE_DIR`、`BACKUP_PASSPHRASE`。クイズの計測 Worker のデプロイ用に `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`（2026-12-06）。ホテル候補の週次取得（`hotels-sync.yml`）用に `RAKUTEN_APP_ID`、`RAKUTEN_AFFILIATE_ID`、`RAKUTEN_ACCESS_KEY`。手元で動かすときは同じ名前を環境変数か `tools/hotels/.env` に置きます（設定例は `tools/hotels/.env.example`。許可サイトを変えるときだけ `RAKUTEN_ORIGIN`、任意で `RAKUTEN_REFERER`）。値はリポジトリに書きません。

## ForLLMとの関連

- `[[AI・自動化]]` — 公式サイトの日次取り込みをGitHub Actionsで自動化し、差分をPR・Issueとして人に渡す運用を実装しています。AIエージェント向けの指示（`AGENTS.md`、`docs/ai/`、`.claude/skills/humanizer-ja/`）も蓄積しており、エージェント運用の実例として参照します。
- `[[UI・デザイン]]` — スマートフォン最優先、44px程度の操作対象、色だけに頼らない表示、ダイアログのフォーカス管理など、公開ページのUI規則を適用する先です。`experiments/` のプロトタイプ運用も含みます。
- `[[開発・トラブルシューティング]]` — 依存なしのNode.js検証、Playwrightの実ブラウザ検証、FTPデプロイの再接続、CIの「失敗を沈黙させない」設計など、運用と障害対応の知識を蓄積します。

上記MOC名は本リポジトリ作成時にVaultを直接確認できていないため、Vault側の実際のMOC名に合わせて修正してください。

## 未解決事項

- **README と実装の不一致**: `README.md`（確認基準日 2026-08-26）は公開サイトを年間スケジュールと予想スカッドの2つとしていますが、`public/data/tools.json` と `docs/project-structure.md` では SUPPORTER TIMELINE、過密日程カレンダー、求・譲投稿フォーマット、入口ページも現役です。
- **THIRD_PARTY_NOTICES と実装の不一致**: `THIRD_PARTY_NOTICES.md` は `public/assets/app.js` が `esm.sh` から modern-screenshot を読み込むと記載していますが、実装は `./vendor/modern-screenshot/modern-screenshot.mjs` を読み込んでいます。`public/experiments/` も既に削除済みです。
- **リポジトリ直下の `undefined/` ディレクトリ**: 入口ページのスクリーンショットPNGが入っていますが、どの文書からも参照されていません。誤って生成された可能性があります。
- **ホテル候補とアフィリエイトの方針（2026-12-10 解決済み）**: 楽天トラベルAPIからの取得は週1回の運用に入っています（`hotels-sync.yml`。2026-12-10時点で `hotel-index.json` は33試合分）。`docs/supporter-timeline-design.md` には、公式サイトの規約（営利目的の行為の禁止）から「アフィリエイトによる収益化を行わない」と決めた記録（2026-08-27）が残っていて、楽天・A8.net の提携リンクを出している運用と食い違っていました。2026-12-10 に Kou の判断で、提携（アフィリエイト）リンクを使う方針にそろえ、設計書の「利用規約から決めたこと」と「再開するときに決めること」を書き換えました。前の決定は「以前の判断」として残しています。公式サイト由来のもの（記事本文、画像、ロゴ）を使わない方針は変えていません。
- **公式由来のロゴ・背番号加工物の利用許諾**: `docs/source-and-license.md` で未確認のままです。
- **フレームワークやビルドツールを使わない判断の理由**: 文書に明示がなく、理由未確認です。
- **ルート `LICENSE` がない**: README が明記しています。方針は未決定です。
- **Node.js の版**: CIは24（`check-latest: true` で最新の24系）を指定しています。Node.js 20 は2026-04-30でサポートが終わったため、2026-10-21のセキュリティ修正（24.22.1）に合わせて上げました。手元の検証は22と24.22.1で通りました。24では `public/assets/ics.js` を `import()` するときに `MODULE_TYPELESS_PACKAGE_JSON` の警告が出ますが、検証の結果には影響しません。
