# AGENTS.md

## プロジェクト概要

京都サンガF.C.に関する次の非公式Webツールを管理します。

- 年間スケジュール: `public/sanga202627season.html`
- 予想スカッド作成: `public/squad.html`
- 将来機能のプロトタイプ・生成・検証ツール

本番公開先はスターレンタルサーバーです。GitHub Pagesは確認環境です。本番反映は、PRが CI と安全柵を通って `main` に自動マージされたあと、GitHub Actions（`.github/workflows/deploy-production.yml`）が自動で行います。手動実行も残っています（2026-12-19 の Kou の決定。`docs/deploy-policy.md`）。

## 最重要ルール

- 日程、節番号、対戦相手、会場、時刻、選手データを明示的な依頼なしに変更しない。
- LocalStorageの既存キー・保存形式を移行方針なしに変更しない。
- 既存利用者の表示設定、カード状態、スカッド保存データを壊さない。
- スマートフォン表示とアクセシビリティを悪化させない。
- 変更は小さく分け、無関係な整形や全面書き換えを避ける。
- 中身がデータだけのPR（取り込みなど）と、規模の小さいコード変更（10ファイル・300行以内）は、CI と安全柵が通れば運営者のOKなしで自動マージされ、そのまま本番へ自動反映される。**マージ＝本番反映**と考えて、出してよい状態になってからPRを出す。`workers/quiz-events/` を変えるPRのマージは、クイズの計測 Worker の本番デプロイにもなる（`docs/workers.md`）。
- 安全柵（`.github/workflows/auto-merge-guardrail.yml`、`tools/guardrail/`）を弱めない。ワークフロー・安全柵・シークレット・大きな削除・外部への送信に当たる変更は、安全柵が止めて運営者の承認を待つ（`docs/deploy-policy.md` の「自動マージの安全柵」）。
- 認証情報、`.env`、秘密鍵、サービスアカウントJSONを保存・公開しない。

## 文書の引き方

無条件で読むのは次の3つだけです。

1. `AGENTS.md`
2. `docs/documentation-policy.md`
3. `docs/project-structure.md`

それ以外は**全文を読まず、必要な節を引きます。** 主要な文書は冒頭に索引を置いてあります。
変更対象別の引き先は次のとおりです。

| 変更対象 | 引く文書 |
| --- | --- |
| 全般・PR | `README.md`、`docs/codex-workflow.md`、`docs/parallel-work-policy.md` |
| 年間スケジュールUI | `docs/dom-inventory.md`、`docs/display-modes.md`、`docs/filtering.md`、`docs/ai/JS_CHANGE_CHECKLIST.md`、`docs/ai/BROWSER_CHECKLIST.md` |
| 日程データ・CSV | `docs/data-schema.md`、`docs/sheets/schedule-columns.md`、`docs/operation-flow.md`、`docs/schedule-audit.md` |
| 予想スカッド | `docs/squad-builder.md`、`docs/players-data-schema.md`、`docs/ai/SQUAD_BROWSER_CHECKLIST.md` |
| LocalStorage | `docs/personalization.md`、`docs/dom-inventory.md`、対象機能の仕様書 |
| Actions・本番反映 | `docs/deploy-policy.md`、`docs/operation-flow.md` |
| 本番サーバーからの取り込み | `docs/production-import.md`、`docs/deploy-policy.md` |
| 公開物の全体像・過去の公開ページ | `docs/production-inventory-audit.md` |
| 入口ページ・ツール一覧・OGP・sitemap・アクセス解析 | `docs/site-index.md`、`docs/ui-prototype-workflow.md` |
| 新機能・大きなUI変更 | `docs/roadmap.md`、`docs/ui-prototype-workflow.md` |
| アウェイ遠征ガイド・ホーム観戦ガイド・ホテル候補 | `docs/hotels-operation-flow.md`、`tools/hotels/README.md` |
| 過密日程カレンダー | `docs/dense-schedule-calendar.md` |
| サンガスタジアム 座席ビュー | `experiments/stadium-3d/README.md` |
| SUPPORTER TIMELINE | `docs/supporter-timeline-design.md`（「現在地と次の一手」から読む）、`experiments/supporter-timeline/README.md` |
| タイムラインのデータ生成 | `docs/supporter-timeline-design.md` の「生成と検証の道具」、`docs/sheets/ticket-sales.2026-08-28.csv` |
| チケット販売スケジュールの取得・解析 | `docs/supporter-timeline-design.md` の「販売スケジュールの取得と解析」「公式サイトの利用条件」 |
| 公式サイトからの情報取得 | `docs/news-extraction-research.md`、`docs/supporter-timeline-design.md` の「公式サイトの利用条件」 |
| Career Path SANGA（サンガ選手の経歴クイズ） | `docs/career-quiz.md`、見た目は `docs/design/career-sanga-DESIGN.md` |
| クイズの計測（Cloudflare Worker・送信ヘルパー・Analytics Engine） | `docs/quiz-events.md`、`docs/workers.md` |

`docs/dom-inventory.md` は `tools/generate-dom-inventory.mjs` が実装から生成します。
class名、id名、data属性の参照箇所は、文書を読むよりこの一覧と `grep` で確認するほうが確実です。

`docs/archive/` は当時の記録であり、現行仕様ではありません。仕様や現状を調べるときの検索対象から
外し、参照する場合も「過去の経緯」としてのみ扱います。現行の答えは必ず現行文書か実装で確認します。

## ドキュメント更新ルール

- 実装や運用を変更した場合は、同じPRで対応する現行文書を更新する。
- 数値、ファイル名、コマンド、状態は実装と自動検証を確認して記載する。
- 過去のWORKLOGや完了済み計画は、当時の記録として書き換えない。
- 古い仕様を残す場合は「履歴」「廃止」「置き換え済み」を冒頭で明示する。
- 現在仕様を末尾への追記だけで表現せず、冒頭の概要・状態も更新する。
- 新規文書の前に既存文書へ統合できないか確認する。
- PR完了時に、文書更新の有無と理由を報告する。

- 自動生成される文書（`docs/dom-inventory.md`）は手で編集せず、生成コマンドを実行して結果をコミットする。

詳細は `docs/documentation-policy.md` を正とします。

## 現在の正本

- 日程: `public/data/matches.json`（57件。うち `is_visible: false` の7件は画面に出さない）
- 選手: `public/data/players.json`（44件。マスコット2件を含む）
- Career Path SANGA（経歴クイズ）の選手データ: `public/data/career-quiz.json`（315件。予想スカッドの `players.json` とは別のデータ。もとのCSVと生成スクリプトはリポジトリに置かない。JSONを手で書き換えず、CSVから作り直す）
- チケット販売スケジュール: `docs/sheets/ticket-sales.current.csv`（GitHub Actionsが1日1回、Jリーグチケット側を更新。公式サイト（sanga-fc.jp）の販売スケジュールと公式の案内も取得する。2026-10-27から一時停止し、2026-11-06に再開。スイッチは `.github/workflows/ticket-sales-sync.yml` の `PAUSE_OFFICIAL_SANGA_FETCH`（現在 `false`）。`true` で停止。停止中は既存CSVを空にしない）
- ホーム戦の手入力販売: `docs/sheets/home-sales.manual.csv`（天皇杯など、Jリーグチケットに載らない案内。日次の取り込みは書き換えない）
- `docs/sheets/schedule.initial.csv` は2026年6月22日時点の49件スナップショットであり、現在値ではない。
- `docs/sheets/ticket-sales.2026-08-28.csv` も同様にスナップショットであり、書き換えない。
- 公開情報更新時は可能な限り出典URLと確認日を残す。
- 不確定情報は `tentative`、候補日、注記で明示する。
- 公開JSONへ個人メモ、運用者メモ、認証情報を含めない。

## 実装上の保護事項

- class名、id名、data属性は参照箇所を確認してから変更する。
- CSSの統合・並べ替えは既存上書きの意図を確認する。
- JavaScript変更は既存LocalStorageデータとの互換性を保つ。
- 公開CSS/JS変更時は `npm run fix:asset-versions` で内容ハッシュ版数を揃える。
- スカッドの画像化対象 `#canvas` 内では、iOS Safari対策として `box-shadow` と `filter: drop-shadow` を追加しない。
- 意味のあるHTML要素を使い、キーボード操作とフォーカス表示を保つ。
- 色だけに依存せず、操作対象は原則44px程度を確保する。
- ダイアログはフォーカス、Esc、背景操作、背面スクロールを確認する。

## 基本検証

検証コマンドは `package.json` に集約しています。GitHub Actionsも同じスクリプトを呼ぶため、
手元とCIで検証内容がずれません。追加の依存はなく、Node.js 24があれば実行できます。

| コマンド | 対象 |
| --- | --- |
| `npm run check` | 下記すべて |
| `npm run check:static` | 日程ページ（データ・JS契約・公開アセット）、Career Path SANGA（経歴クイズ）の規則、入口ページとSEO用の生成物、本番取り込みスクリプト、クイズの計測 |
| `npm run check:timeline` | SUPPORTER TIMELINE（`calendar-events` の生成物が最新か、内容が仕様どおりか）。`check:static` から呼ぶ |
| `npm run check:ticket-sales` | チケット販売スケジュールの解析（作り物の入力で結果が変わっていないか）。`check:timeline` から呼ぶ |
| `npm run check:sync-stall` | 取り込みの滞りの判定（作り物の入力で結果が変わっていないか）。`check:timeline` から呼ぶ |
| `npm run check:import-pr-body` | 取り込みPRの本文（作り物の前後から、変わったものだけを書いた本文ができるか）。`check:timeline` から呼ぶ |
| `npm run check:ticket-sales:current` | 現在値のチケット販売CSVから `calendar-events` を組み立てられるか。`check:timeline` から呼ぶ |
| `npm run check:squad` | 予想スカッド（JS構文・選手データ・静的契約） |
| `npm run check:squad:browser` | スカッドの実ブラウザレイアウト（Playwright必須） |
| `npm run check:career-quiz` | Career Path SANGA（経歴クイズ）の規則 `public/assets/career-quiz-core.js`（出題の対象、枠、四択、得点、シェア文、偏差値の計算）。作り物の選手で確かめる。書体が決まりどおり（題だけ DM Serif Display、ほかはシステムのゴシック。消した書体や外部の書体を読まない）かも確かめる（`tools/check-career-quiz-fonts.mjs`）。`check:static` から呼ぶ |
| `npm run check:seo` | 入口ページのカード、`sitemap.xml` / `robots.txt`、各ページの OGP・canonical が `tools/build-seo.mjs` の生成結果と一致するか。`check:static` から呼ぶ。直すときは `npm run generate:seo` |
| `npm run check:tools` | 本番取り込みスクリプト（JS構文と、検証用FTPサーバーを使った動作確認）。`check:static` から呼ぶ |
| `npm run check:workers` | クイズの計測の受け口 `workers/quiz-events/`（検証・行への変換・応答・ログを出さないこと）と送信ヘルパー `public/assets/quiz-events.js`（受け口と値の候補・上限が揃っていることも）。`wrangler` なしで `node:test` だけで確かめる。`check:static` から呼ぶ |

`npm run check:squad:browser` はPlaywrightを利用できる環境でのみ実行します。GitHub ActionsはPR時と
本番デプロイ前に、3画面幅・4種類の控え人数・17フォーメーション・8スタイルの組み合わせをChromiumで
検証します。iPhone Safari等の実機確認は `docs/ai/SQUAD_BROWSER_CHECKLIST.md` に従います。

検証内容を増減する場合は `package.json` のスクリプトを変更します。ワークフローYAMLへ検証コマンドを
直接書き足さないでください。

## 作業とPR

1. 必読文書を確認する。
2. 変更対象、影響範囲、変更しないものを整理する。
3. 必要に応じて `docs/ai/GOAL.md` と `docs/ai/PLAN.md` を更新する。
4. 小さな単位で変更し、対象別検証を行う。
5. 実装と現行文書を同期する。
6. 必要に応じて `docs/ai/WORKLOG.md` に記録する。
7. 変更ファイル、確認結果、未確認事項、残課題、人間が確認すべき点を報告する。

PRタイトル、本文、Summary、Testing、作業後の報告は日本語で記載します。ドキュメントのみのPRでは `public/` を変更しません。`public/` を変えるPRは、マージされると自動で本番へ反映されます。

## PR・マージ・確認の決まり

過去の指示書（2026-11〜12）が毎回書いていた決まりを、2026-12-11 にここへまとめました。
括弧の中は根拠です。`docs/archive/` のものは当時の記録で、現行仕様ではありません。

### PRとマージ

2026-12-19 に Kou が方針を変え、2026-12-20 にデジタル庁「AI駆動開発実践ガイドブック DS-930」の線引きに合わせて見直しました。**中身がデータだけのPRと、規模の小さいコード変更は、CI と安全柵が通れば運営者のOKなしで自動マージ・自動の本番反映になります。**
運営者の承認が要るのは、安全柵が止めたPR（大きいコード変更、削除・権限・外部送信・デプロイ設定・課金に当たるもの）だけです。合否は決まった検査（`静的検証`）と規則（`guardrail`）だけで決め、AI の評価だけでは通しません。仕組みと止める条件は `docs/deploy-policy.md` の「自動マージの安全柵」と「自動の本番反映」にあります。
自動マージ・本番反映・反映後の確認が失敗したときと、安全柵で止まったときだけ、`automation-alert` ラベルの Issue で運営者に知らせが届きます。

1. PRは出してよい状態になってから出す。下書き（Draft）で出しても、安全柵を通れば自動で Ready になり、必須チェック（`静的検証`・`guardrail`）が通った時点で自動マージされ、本番へ反映される。あとから push を重ねるつもりなら、まだPRを出さない。
2. 安全柵に当たる変更（ワークフロー・CI・安全柵とこの `AGENTS.md`、シークレット・認証、大きな削除・破壊的な削除、外部への送信・購入、データ以外の変更が10ファイルか300行を超えるもの）を含むPRは、`needs-kou-approval` ラベルとコメントで止まる。運営者が中身を確かめて `kou-approved` ラベルを付けると通り、新しい push があると承認は外れる。**`kou-approved` はエージェントが付けない・外さない。** エージェントも `koteikara` のアカウントで動くので、仕組みの上では運営者本人と見分けられない。付けてよいと言われても付けず、運営者に画面で付けてもらう。`needs-kou-approval` も手で外さない（安全柵が付け外しする）。
3. 明示的な指示なしに GitHub Actions のワークフローを手で起動しない。`workflow_dispatch` も再実行も同じ（チケット販売の取り込み、ホテルの取得、本番デプロイ、Pages）。マージ後の本番反映のような自動のきっかけで動くのは構わない（`docs/archive/instructions/supporter-tools-listing.md`、`docs/archive/instructions/career-sanga-quiz.md`）。
4. 自動取り込みのPR（`automation/*` のブランチ）と、ほかの作業のPRに触れない。ブランチの更新、クローズ、コメント、中身の取り込みをしない。直すときは `main` から別のブランチ・別のPRにする（`docs/archive/instructions/fix-past-deadline-ics-revival.md`、`docs/archive/instructions/sync-followups-4.md`）。
5. `main` へ直接 push しない（ブランチ保護で禁止）。外部の Action はコミットハッシュで固定する（`npm run check:guardrail` が確かめる）。マージは merge commit で行い、squash と rebase は使わない。自動マージも merge commit。手でマージするときは、確かめた先頭のコミットを指定する（`gh pr merge <番号> --merge --match-head-commit <SHA>`）（`docs/archive/instructions/career-quiz-followup-1.md` の §0、`docs/archive/audits/pr427.md`）。

### 監査

6. 監査役は読むだけにする。コメント、push、Ready、マージ、デプロイ、ラベルの付け外し、Cloudflare への書き込みをしない。運営者が決めることは監査役が決めず、「【運営者判断】」と書いて申し送る（当時の記録では「【Kou判断】」）（`docs/archive/audits/pr438-r2.md`、`docs/archive/instructions/pre-q3-cleanup.md`、`docs/archive/audits/pr437.md`）。

### 確認

7. 本番反映のあとは、公開ファイルを本番から `?t=<時刻>` を付けて取り、反映した `main` の同じファイルと sha256 で照合する。本番デプロイのワークフローが最後に自動で行う（「反映後の確認」ジョブ、`tools/guardrail/verify-production.mjs`）。**「デプロイしました」では完了にしない。** この照合が通り、反映したコミットの commit status `本番反映` が success になってはじめて「本番に出た」と報告する。失敗すると Issue で知らせる。ブラウザでの確認（`docs/deploy-policy.md` の `tools/check-production-pages.mjs`）とは別に行う（`docs/archive/instructions/release-pr428.md`、`docs/archive/audits/pr427.md`）。
8. スクリーンショットは `docs/ai/screenshots/<日付>-<名前>/` に置く。PR本文には `https://raw.githubusercontent.com/koteikara/Sanga/<SHA>/<パス>` で画像として埋め込む。`github.com/…/blob/…?raw=true` や、バッククォートで囲んだURLは画像として出ない（`docs/archive/audits/pr428.md`、`docs/archive/audits/pr438.md`）。
9. 実機確認のために手元のサーバーをトンネルで外へ出すときは、`./public` だけを配る。手元のリポジトリの根には、コミットしない非公開の資料を置くことがあるので配らない。終わったら、自分で起こしたサーバーとトンネルだけを止める（`docs/archive/instructions/career-sanga-quiz-redesign.md`）。
10. 検査を足すPRでは、直す前のコード、またはわざと壊したコピーで、その検査が落ちることを確かめる。結果はPR本文に書き、コピーはコミットしない（`docs/parallel-work-policy.md` の 3、`docs/archive/instructions/pre-q3-cleanup.md`、`docs/archive/instructions/career-quiz-school-names.md`）。

### Career Path SANGA のデータ

11. `public/data/career-quiz.json` は1選手1行で、`id` の番号順に並べる（差分を読みやすくするため。`docs/career-quiz.md` の「形」、`docs/archive/audits/q1-json.md`）。
12. 学校名は `docs/career-quiz.md` の「学校名の表記」に従う。規則の境目にある学校（`北海道札幌あすかぜ高校`、`岡山県作陽高校`、`梅村学園三重高校`、`静岡学園高校`）は、決めた形を変えない。理由は同じ節に書いてある（`docs/archive/instructions/career-quiz-school-names.md` の §10）。

## プロジェクト文脈の同期

作業開始時に `PROJECT_CONTEXT.md` を読み、技術構成、設計判断、ForLLM Vaultとの関係を確認します。
技術構成や設計判断を変更した場合は、実装と同じ作業内で `PROJECT_CONTEXT.md` の該当箇所と
`updated` を更新します。
