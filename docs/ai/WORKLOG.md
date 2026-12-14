# WORKLOG.md

## 目的

現在および今後の作業記録の入口です。長期化を避けるため、一定期間ごとに `docs/archive/ai/` へ分割します。

過去の記録:

- `docs/archive/ai/WORKLOG-2026-06-22_to_2026-07-09.md`

## 記録する作業

- 将来の保守に必要な設計判断がある。
- 手動・実機確認の結果を残す必要がある。
- 未確認事項、残課題、互換性上の注意がある。
- PR本文だけでは後から探しにくい。

軽微な文書修正など、PR本文で十分に追跡できる作業は重複記録しません。

## 記録形式

```markdown
## YYYY-MM-DD 作業テーマ

### 変更ファイル

### 変更内容

### 確認結果

### 未確認項目

### 残課題

### 人間が確認すべき点
```

## 現在の記録

新しい記録はこの下へ追加します。

## 2026-12-14 購読フィードの DTSTAMP を巻き戻さない／日程更新の手順を今の正本に合わせる（下書きPR）

### 変更ファイル

`tools/build-ics-feed.js`、`tools/check-ics-stamp.js`（新規）、`package.json`（`check:ics-feed`）、
`docs/supporter-timeline-design.md`、`docs/operation-flow.md`、本ファイル。

### 変更内容

- 購読フィードの DTSTAMP を、JSONの予定の更新時刻のいちばん新しいものと、前回のフィードの DTSTAMP の大きいほうにした。
  新しく墓標にする予定の LAST-MODIFIED も、その予定の元の更新時刻より戻さない（#422 で 11/25 → 11/9 に戻った件。`audits/pr422.md`）。
- `docs/operation-flow.md` の1〜5を書き直した。正本は `public/data/matches.json`（57件）で、6月のスナップショット
  `docs/sheets/schedule.initial.csv` から作り直さない。数試合はJSONを直接、まとめて直すときは今のJSONから作ったCSVで
  スプレッドシートを使い、変えた行だけ戻す。生成物の作り直し（`generate:away`・`generate:timeline`）と `npm run check`。
  確認項目の「38件」「sec16 が未定」「※1〜※7」を今のデータに合わせた。

### 確認結果

- `tools/check-ics-stamp.js` は、直す前の `build-ics-feed.js` で2件落ちる（DTSTAMP 20300910 → 20300901、墓標の LAST-MODIFIED 同じ）。直した後は通る。
- `npm run generate:ics-feed` で `public/timeline.ics`・`public/timeline-events.ics` は変わらない（今の main では巻き戻りが起きていないため）。
- いまの `matches.json` → `export-matches-to-sheet-csv.js` → `generate-matches-from-csv.js` の往復で、違いは全行の `updated_at` と `meta.source` だけ。
- `npm run check` が成功。

### 未確認項目

購読しているカレンダーアプリでの見え方（中身は変わっていない）。

### 残課題

Q4（`quiz_finished` の送信と偏差値）は、この PR に入れていない。`docs/schedule-audit.md` の「38試合」「sec01〜sec38」の観点も古い。

### 人間が確認すべき点

DTSTAMP を前回の値より戻さない決め方でよいか。手順書の「数試合はJSONを直接直す」が今の運用と合っているか。

## 2026-12-11 ACLアウェイの記事の時刻を、キックオフの「日本時間」の併記から JST に直す（下書きPR）

### 変更ファイル

`tools/parse-news-times.js`、`tools/check-news-times-acl-away.mjs`（新規）、`package.json`（`check:news`）、
`tools/fixtures/news-articles/90015.html`・`90029.html`〜`90031.html`、`tools/fixtures/news-matches.sample.json`（smp07・smp08）、
`tools/fixtures/news-acl-away.sample.csv`・`news-acl-away-times.sample.csv`（新規）、`docs/supporter-timeline-design.md`、本ファイル。

### 変更内容

- 運営者の決定（2026-12-11）: ACLアウェイ戦の開門時刻のずれは、試合ごとの手入力ではなくパーサーで直す。
- ACLアウェイの試合に結び付いた記事は、キックオフの行の `HH:MM…(日本時間 HH:MM)` から時差を求め、
  現地の時刻で書かれた行（入場開始・当日券・前売など）を JST に直す。応募の締切はずらさない。
- 併記が無い・食い違う・15分刻みでない・日付をまたぐときは、ずらさずに行を出さず、標準エラーに警告する
  （GitHub Actions では `::warning::`）。出力は止めない。
- 記事のキックオフ（日本時間）が `matches.json` の `kickoff_time` と違えば、記事の時差でずらして警告だけ出す。
- イベントIDの時刻は JST に直したあとの時刻になる。
- 既存の作り物 90015（smp06）に `(日本時間 19:00)` を足した。日本と同じ時間帯の会場の形で、出力は変わらない。

### 確認結果

- 新しいテスト（`tools/check-news-times-acl-away.mjs`）は、直す前の `parse-news-times.js` で4つ中3つ落ち、
  新しい期待値（`news-acl-away-times.sample.csv`）との `--check` も「一致しません」で落ちた。直したあとは通る。
- 記事22105 の手の行（`news-22105-acl-md6-flow-1715`）は、あってもなくても `calendar-events.json` の生成結果が同じ
  （2026-12-11、`tmp/` に書いて比べた）。フィードの墓標も期限切れで、`timeline-events.ics` に22105の UID は無い。
- `npm run check` が通る。公開JSON・ICS・`news-times.current.csv`・`news-times.manual.csv` は書き換えていない。

### 未確認項目

- 実際の公式記事での読み取り（取り込みで本文を取るのは次の同期。acl-md8 の記事はまだ出ていない）。

### 残課題

- 記事22105 の `add` 行を残すか消すか（運営者判断）。

### 人間が確認すべき点

- acl-md8 の案内が出たら、取り込みPRの `news-times.current.csv` で入場開始などが JST（現地 + 2時間）で出ているか。

## 2026-12-11 Career Path SANGA の出典 URL を文書から外し、90 ハウスの英語名の決定を残す（下書きPR）

### 変更ファイル

`docs/career-quiz.md`、`docs/squad-builder.md`、`docs/players-data-schema.md`、`docs/ai/WORKLOG.md`。

### 変更内容

運営者が 2026-12-11 に、GrokBot の監査で残っていた判断待ちのうち 2 件を決めた。

- Career Path SANGA の出典 URL は「公開しない」に揃える。`docs/career-quiz.md` の「正本」は URL を公開しないと書いていたが、
  「データの作り方」の 2 か所（`M474` の加入内定のお知らせ、`M220` の柏レイソルのお知らせ）に URL があった。URL を外し、
  発行元と日付だけを残した。「正本」に、この文書にも URL を書かないことを足した。
- 予想スカッドの 90 ハウスの英語名は `HAUS` のまま。公式の選手一覧の英語 `HALLS` との食い違いを、運営者がクラブ公式の
  ユニフォーム販売サイトの選択肢で `HAUS` と確かめた。理由を `docs/squad-builder.md` の「選手データについて」に書き、
  `docs/players-data-schema.md` の `nameEn` の行から参照した。`players.json` とタイル画像は変えていない。

公開物（`public/` 配下）の変更はない。

### 確認結果

現行の文書・公開データ（`docs/archive/` と過去の WORKLOG を除く）で、クイズの出典 URL が残っていないことを grep で確かめた。
`public/data/career-quiz.json` は、もとから検査（`tools/validate-career-quiz.js`）で URL を受け付けない。
`docs/archive/` にもクイズの出典 URL は無かった。`npm run check` の結果は PR に書く。

### 未確認項目

外した URL は git の履歴には残る。履歴の書き換えはしていない。

### 残課題

ACL アウェイの開門時刻の時差（パーサーを直す方針。運営者が 2026-12-11 に決めた）は別の PR。

### 人間が確認すべき点

出典の書き方（発行元と日付だけで、記事番号も書かない）でよいか。

## 2026-12-11 GrokBot の指示書・監査メモをアーカイブへ整理する（下書きPR）

### 変更ファイル

`docs/archive/instructions/`（14件）、`docs/archive/audits/`（21件）、`docs/archive/research/`（3件）、
`docs/archive/design/`（1件）を新規。`docs/archive/README.md`、`docs/site-index.md`、`docs/deploy-policy.md`、
`docs/supporter-timeline-design.md`、`docs/ai/WORKLOG.md`。

### 変更内容

運営者から受け取った zip（GrokBot が 2026-11-23〜12-10 に書いた指示書・監査メモ・調査・デザインメモ 58件）を、
現行文書と突き合わせて仕分けた。現行文書に無い情報（判断の理由、却下した案、未対応の課題、運用の実測）を含む39件を
`docs/archive/` に置き、既存のアーカイブと同じ `> [!NOTE]` の冒頭（状態・現行の参照先・移動元・アーカイブ日）を付けた。
中身が現行文書や git 履歴と重なる19件は入れず、理由を `docs/archive/README.md` に書いた。

公開リポジトリなので、次を伏せ字にした: 運営者の別サイトのドメインと同じ Cloudflare アカウントの別 Worker の名前、
相手の X アカウントの表示名・数値 ID・自己紹介、学校の公式サイトの URL（出典 URL を公開しない決まり）、
非公開の出典メモの中身の要約。Cloudflare のアカウント名（メールアドレス）を含んでいた `quiz-events-worker.md` は、中身が現行文書と重なるので入れていない。

アーカイブにしか無かった運用の情報は、現行文書へ要点と参照先を足した。

- `docs/site-index.md`「フォーム側の設定（Google の管理画面）」: `privacy.html` が前提にしている Google フォームの設定
- `docs/deploy-policy.md`: 本番はスターサーバーのフリープランで、3か月ごとに更新の手続きが要ること
- `docs/supporter-timeline-design.md`: チケット同期の定期実行が7〜22時間遅れて始まった実測と、ACL アウェイの時差の直し方の案のありか

公開物（`public/` 配下）の変更はない。

### 確認結果

`npm run check` の結果は PR に書く。伏せ字の対象（メールアドレス、別プロジェクトの名前、相手の数値 ID・表示名、学校の URL）が
`docs/archive/` に残っていないことを grep で確かめた。

### 未確認項目

フォームの実際の設定（Google の画面）は見ていない。手順書どおりに作ったという前提で書いた。

### 残課題

監査メモにあって、いまも直っていない主なもの（2026-12-11 に main 3f4032a で確認）:

- ACL アウェイ戦の開門時刻の時差（`parse-news-times.js` の `readGateOpen` / `atMatchDate`）。次は acl-md8（2027-02-16、タイ）
- 非表示にした試合の `match_date` を空にすると、墓標が期限なしで残り `--check` も通る。`operation-flow.md` に注記が無い（`audits/pr474.md`）
- 購読フィードの DTSTAMP と新しい墓標の LAST-MODIFIED が巻き戻ることがある（`build-ics-feed.js` の `stampOf`。`audits/pr422.md`）
- クイズの結果の面のフッターのリンクが同じタブで開き、結果が消える。`.bar-toggle` の高さが 36px（`audits/career-quiz-live.md`）
- リポジトリ直下に `undefined/`（PNG 6枚。#413 のマージコミット `cae60f8` で入った）が残っている

### 人間が確認すべき点

入れなかった19件の判断（必要なら zip から足せる）。伏せ字の範囲。

## 2026-12-10 ホテル取得が非表示の試合を拾わないようにする（下書きPR）

### 変更ファイル

- `tools/hotels/build_match_hotels.py`（`is_hidden()` を足し、`upcoming_domestic_away()` と `upcoming_home()` の両方で使う。`--match-id` で非表示の試合を明示したら標準エラーに注意）
- `tools/hotels/check_skip_hidden.py`（新規。実APIなし）、`package.json`（`check:away` の `py_compile` と実行に足した）
- 文書: `docs/hotels-operation-flow.md`、`tools/hotels/README.md`。この WORKLOG の #474 の残課題に「解消済み」を付けた（元の記述は残した）

### 変更内容

`upcoming_domestic_away()` が `matches.json` の `is_visible` を見ていなかった（#474 の監査の nit）。ホームの `upcoming_home()` は前から除いていた。今の非表示7試合（sec42〜44、46〜49）は `home_away` が空で当たらず実害は無かったが、`home_away: "A"` の付いた枠を非表示にすると、週次の取得が楽天APIを叩き、公開JSONと索引に載せるところだった。
判定は `match.get("is_visible") is False`（キーが無い試合は表示扱い）。アウェイ遠征ガイドの生成（`generate-away-guide.js`）とホーム観戦ガイド（`home-guide.js`）と同じ考え方。
`--match-id` は今までどおり取る（止めない）。非表示にする前に取った公開JSONと索引の項目は自動では消さない（範囲外）。今の公開データには非表示の試合のホテルは無い。

### 確認結果

- 修正前のコードで `check_skip_hidden.py` は失敗した（`upcoming_domestic_away` が `away-hidden` を返す、`main --all-away --all-home` に `away-hidden` が渡る、`--match-id` の注意が出ない）。修正後は通る
- `upcoming_home()` から非表示の除外を外す改変で、検査が落ちることを確かめて戻した
- 本物の `matches.json`（2026-12-10 基準）: `upcoming_domestic_away()` と `upcoming_home()` で22試合が選ばれ、非表示の7試合は1件も入らない
- `check_keep_past_nights.py` も通る。`npm run check:static` が成功。`public/` に差分なし

### 未確認項目

次の週次取得（2026-12-14 月曜）の結果。この変更では選ばれる試合は変わらないので、差分は出ないはず。

### 残課題

非表示にした試合の、すでにある `public/data/hotels/{match_id}.json` と索引の項目を消す仕組みは無い（今は該当なし）。

### 人間が確認すべき点

`--match-id` で非表示の試合を明示したときに、止めずに注意だけ出す扱いでよいか。

## 2026-12-10 公式の販売スケジュールに天皇杯の見出しが載っても解析を止めない（下書きPR）

### 変更ファイル

- `tools/parse-ticket-sales.js`（節番号が無く `dd` が空の見出しを読み飛ばす。`parseSchedule` を `module.exports` で出し、`require.main === module` のときだけ実行）
- `tools/check-ticket-sales-skip.js`（新規。作り物の入力で読み飛ばしと失敗の境目を確かめる）、`package.json`（`check:ticket-sales` から呼ぶ）
- `tools/fixtures/ticket-sales.sample.html`（架空カップの回戦の見出しを2件。`ticket-sales.sample.csv` は変わらない）
- 文書: `docs/supporter-timeline-design.md`（解析が読む形を5つに、「天皇杯の見出しで解析が止まった」、冒頭の状態と索引）

### 変更内容

2026-12-09 の日次実行（run 110）から、公式の `/ticket/schedule` に天皇杯の見出し3件（２回戦・３回戦・ラウンド１６）が載り、「節番号が見つかりません」で解析全体が止まっていた。最後の成功は 2026-12-08 11:42 JST（run 109）。2回続いた run 111（2026-12-10 12:49 JST）で Issue #470 に `fetch-fail` が付いた。
コードの不具合ではなく、公式ページの変化に対する想定漏れ。節番号が無く、`dd` が空（タグを除くと空白だけで、表も画像も無い）の見出しだけを読み飛ばす。行は作らず、試合の件数にも数えない。読み飛ばしは標準エラーに出す（標準出力は取り込みPRの本文になるため）。`dd` に表・文字・画像があれば今までどおり失敗。見出しがすべて読み飛ばしの対象なら失敗（空のCSVにしない）。
画像だけの `dd` を失敗側に入れたのは指示書に無い足し。2026-10-15〜10-30 に販売スケジュールが画像だけになったことがあるため。

### 確認結果

- 修正前のコードで `tools/check-ticket-sales-skip.js` は「節番号が見つかりません: 架空カップ … ２回戦」で失敗した。修正後は通る
- 読み飛ばしを標準出力に出す改変、画像の条件を外す改変で、それぞれ検査が落ちることを確かめて戻した
- 見出しがすべて読み飛ばしの対象の入力（作り物）は「行を作る試合が1件もありません」で失敗し、CSVを書かない
- 公式ページを1回取得し（2026-12-10 14:22 JST ごろ、`tmp/` のみ）、修正後のパーサで試合23件・163行。標準エラーに天皇杯3件の読み飛ばし。移ろう2列を除いて `docs/sheets/ticket-sales.current.csv` と163行すべて一致。現在のCSVの写し（`tmp/`）に `--keep-unchanged` で当てると「変化なし」
- `npm run check:static` が成功。`public/` と `docs/sheets/*.current.csv` に差分なし

### 未確認項目

マージ後の日次実行（または手動実行）で、ジョブが緑になること。新しい取り込みPRがコンフリクトしないこと。

### 残課題

来季以降、販売表のある天皇杯（ホーム開催の回戦など）が公式に載ると、節番号が無いので再び失敗する。失敗として気付ける形のまま残した（設計文書の「今後」）。

### 人間が確認すべき点

- マージ後、`ticket-sales-sync.yml` の手動実行（`force_pr` なし）で立つ新しい取り込みPRの中身。#473 は古い main の上でコンフリクトしているので使わない（新しいPRが立てば自動で閉じる）
- **期限: 2026-12-13。** 取り込みに岡山戦（sec20）の FC の応募締切 2026-12-13T23:59+09:00 が入る。その前に取り込みPRのマージと本番反映（手動デプロイ）を済ませる
- その次の日次実行で Issue #470 が自動で閉じるか（手で閉じない）

## 2026-12-10 ルヴァン杯 sec46〜sec49 の墓標に期限を付ける（下書きPR）

### 変更ファイル

- `public/data/matches.json`（2026-10-06 の e9a5466 で消した sec46〜sec49 の4行を、消す前の位置に戻した。値は `git show e9a5466^:public/data/matches.json` のまま、`is_visible` を `false`、`updated_at` を 2026-12-10 00:00 にした。件数は53→57）
- 件数の期待値: `package.json`（`--expected-count 57`）、`tools/validate-matches.js`、`AGENTS.md`、`README.md`、`PROJECT_CONTEXT.md`、`docs/project-structure.md`、`docs/deploy-policy.md`、`docs/operation-flow.md`、`docs/sheets/schedule-template.md`、`docs/sheets/schedule-columns.md`
- `tools/build-ics-feed.js`（試合を引けない墓標があると `--check` を失敗させ、生成では注意を出す）、`tools/check-tombstone-expiry.js`（その確認）
- `tools/parse-news-list.js`（記事の見出しから試合を引くとき、非表示の試合を候補にしない）
- 生成物: `public/timeline.ics`、版数（`npm run generate:timeline`）。`calendar-events.json` と `experiments/` の生成物は変わらない
- 文書: `docs/operation-flow.md`、`docs/supporter-timeline-design.md`（墓標の項と、ホテル提案の節）

### 変更内容

10/3 の町田戦でルヴァン杯4回戦敗退となり、e9a5466 で準々決勝・準決勝（sec46〜sec49）の行を消した。墓標の期限は UID から試合を引いて「試合日+7日」で決めるため、行が無いと期限が付かず、4件の墓標が `public/timeline.ics` に残り続けていた。
#472 の天皇杯と同じく、行を戻して `is_visible: false` にした（A案）。B案（行を戻さず、墓標自身の日付から期限を決める）は採らなかった。墓標の `DTSTART` は 9 月の生成で試合日より1日早くずれており（sec46 は試合日 11-11 に対して 20261110）、期限も1日ずれるため。期限の決め方を「試合日」の1つに保てる。
sec46（2026-11-11）・sec47（2026-11-15）の墓標はこの生成で外れた。sec48（2027-03-24）・sec49（2027-03-28）は試合日がまだ先なので、期限の 2027-03-31・2027-04-04 の 23:59:59 まで墓標のまま残る。
同じことが起きないよう、試合を引けない墓標があると `build-ics-feed.js --check` が失敗するようにした。

### 確認結果

- `npm run check`、`npm run check:squad:browser`（PR本文）
- `public/timeline.ics` を main と UID ごとに比べた: 消えたのは `match-sec46` と `match-sec47`（どちらも墓標、SEQUENCE 2）だけ。残る145件は本文も SEQUENCE も同じ。`timeline-events.ics` は変化なし
- main の `matches.json`（行を消したまま）を渡すと、`build-ics-feed.js --check` は sec46〜sec49 の4件を挙げて失敗する
- Chromium（ローカル配信、幅390）: 年間スケジュール（50件）・過密日程カレンダー・タイムライン（試合選択を含む）・予想スカッドの試合選択に sec46〜sec49 は出ない。main と同じ表示。コンソールエラーなし

### 未確認項目

購読しているカレンダーアプリでの見え方（sec46・sec47 は以前から取り消し済みなので、外れても見た目は変わらないはず）。

### 残課題

**解消済み（2026-12-10、「ホテル取得が非表示の試合を拾わないようにする」の記録）。** 当時の記述: `tools/hotels/build_match_hotels.py` の `upcoming_domestic_away()` は `is_visible` を見ていない（戻した4行はホーム／アウェイが空なので対象外）。

### 人間が確認すべき点

件数の期待値を57に戻したこと。sec48・sec49 の墓標が 2027-04 まで残ること。

## 2026-12-10 天皇杯ラウンド16敗退で、準々決勝以降（sec42〜sec44）を非表示にする（下書きPR）

### 変更ファイル

- `public/data/matches.json`（sec42〜sec44 の `is_visible` を `false`、その3行と `meta` の `updated_at`。件数は53のまま）
- `public/assets/app.js`（年間スケジュールで `is_visible: false` を出さない）、`public/assets/timeline.js`（自分の予定の試合選択と、これからのホーム戦の数えで同じ）
- `tools/generate-calendar-events.js`（非表示の試合だけに結び付く予定を出さない）、`tools/validate-calendar-events.js`（それを確かめる）
- 生成物: `public/data/calendar-events.json`、`public/timeline.ics`、`experiments/supporter-timeline/calendar-events.sample.json`、版数（`npm run generate:timeline`）
- 文書: `docs/operation-flow.md`、`docs/data-schema.md`、`docs/sheets/schedule-columns.md`、`docs/supporter-timeline-design.md`。同じPRで、ロードマップとホテルの文書を今の運用に合わせた（PR本文）

### 変更内容

2026-12-09 の天皇杯ラウンド16（sec41、対サンフレッチェ広島）に 1-2 で敗れた。出典: Jリーグ公式の試合ページ https://www.jleague.jp/match/emperor/2026/120907/ （2026-12-10確認）。
勝ち上がり前提で載せていた準々決勝 sec42（2026-12-23）・準決勝 sec43（12-27）・決勝 sec44（2027-01-01）を公開画面から外した。sec39〜sec41 は行った試合なので残す。sec41 の結果欄は空のまま。

行は消さずに非表示にした。購読フィードの墓標は UID から試合を引いて「試合日+7日」の期限を決めるため、行を消すと期限が付かない。
2026-10-06 に行を消したルヴァン杯 sec46〜sec49 の墓標は、実際に期限なしで `public/timeline.ics` に残っている。
`is_visible: false` は、過密日程カレンダー・予想スカッド・ガイドは前から守っていたが、年間スケジュールとタイムラインの生成は見ていなかったので直した。

`docs/sheets/schedule.initial.csv` は書き換えていない。2026-06-22 時点のスナップショット（`AGENTS.md`）で、今の `matches.json` と45試合で中身が違い、ACL の8試合が無く、ルヴァン杯 sec46〜sec49 が残っている。ここから `generate-matches-from-csv.js` で作り直すと日程が壊れるため、`matches.json` の3行だけを直した。

### 確認結果

- `npm run check` が成功（`check:static` と `check:squad`）
- `public/timeline.ics`: `match-sec42/43/44` が `STATUS:CANCELLED`、`SEQUENCE` 2→3（1回だけ）。`tools/build-ics-feed.js` の `tombstoneExpiry` / `tombstonesFor` を実データで呼び、期限が 2026-12-30・2027-01-03・2027-01-08 の 23:59:59 で、その直後に落ちることを確かめた（墓標が落ちるのは、その時刻より新しい予定の変更を含む生成のとき）
- `tools/validate-calendar-events.js` は、変更前の `calendar-events.json` で sec42〜sec44 の3件を検出して落ちる
- Chromium（ローカル配信、幅390）: 年間スケジュールのカードは53→50で天皇杯は sec39〜sec41 だけ、過密日程カレンダーとタイムラインに 12/23・12/27・1/1 の天皇杯が出ない、自分の予定の試合選択から sec42〜sec44 が消えた、コンソールエラーなし。変更前の `public/` では3ページとも出ることも確かめた

### 未確認項目

GitHub Pages（ステージング）での表示（マージ後）。購読しているカレンダーアプリで実際に消えるか。

### 残課題

ルヴァン杯 sec46〜sec49 の墓標が期限なしで残っている（別PR）。`docs/operation-flow.md` の「CSVから作り直す」手順が、スナップショット扱いの CSV と食い違っている。

### 人間が確認すべき点

行を残して非表示にする扱いでよいか。`experiments/` の生成物（`calendar-events.sample.json`）が変わったこと（手で触ってはいない。検証が `public/data/matches.json` から作り直して突き合わせるため）。

## 2026-12-03 サポーター仲間のツールにも画面のサムネイルを載せる（同じ下書きPR）

### 変更ファイル

- `public/assets/thumbs/stadium-seat-guide.webp`（25.0KB）、`public/assets/thumbs/sanga-chant.webp`（15.4KB）。どちらも 344×704
- `public/data/tools.json`（2件に `thumb` と `thumbAlt`）、`public/index.html`（生成）、`public/assets/index.css`（5:2 をやめ、バッジと矢印に `z-index`）、`public/assets/index-page.js`（`alt`）
- `tools/build-seo.mjs`（community だけ `alt` に `thumbAlt`）、`tools/validate-tools.js`（community も `thumb` 必須、`thumbAlt` 必須）
- `docs/site-index.md`、`docs/ui-prototype-workflow.md`、`PROJECT_CONTEXT.md`、`docs/ai/screenshots/2026-12-03-community-tools/`（5枚を撮り直し）

### 変更内容

依頼者の判断（「キャプチャ有りのリンクの方がいい」）で、色面だけだった2件を、現役と同じ「色面（4/3）＋スマホ画面」にした。
撮影は 430×880・密度2・`ja-JP`・`Asia/Tokyo` で公開ページを開き、ブラウザの canvas で WebP 344×704・品質0.82 にした。初期状態のまま。

- 座席案内メーカー: 見本の案内 `.preview`（先頭から2051px）の12px上まで送って撮った（ジェフ千葉戦・N7ブロック）
- チャント練習: ページ先頭。YouTube 系ホストへのリクエストを止め、`section.video` を撮影時だけ `display: none`。動画フレームも黒枠も写っていない
- 両方とも、解析の送信（Cloudflare のビーコン、`/hit`）を止めて撮った

### 確認結果

- `npm run check` が成功。community の `thumb` を消す・`thumbAlt` を消す・`thumb` を外部URLにする・live に `thumbAlt` を書く、でそれぞれ `validate-tools.js` が落ちることを確かめて戻した
- Chromium（ローカル配信）: 幅320・390・1366で横溢れなし（ナビ・カード・運営者の右端がビューポート内）、コンソールエラーなし。
  色面は4/3、バッジは画像より前。JavaScript 無効でも画像（alt 付き）・バッジ・運営者リンクが見える。事前出力を外した組み立てでも community の `alt` が出て、現役・ARCHIVE は `alt=""` のまま

### 未確認項目

iPhone Safari 等の実機表示。本人の確認（キャプチャを含む）。

### 残課題

相手サイトの見た目が変わったら撮り直す。マージと本番反映は依頼者の明示のあと。

### 人間が確認すべき点

撮った位置（座席案内メーカーは見本の案内、チャント練習は動画欄を隠した先頭）を本人が了承するか。

## 2026-12-03 サポーター仲間のツールを入口に載せる（下書き・本人確認前）

### 変更ファイル

- `public/data/tools.json`（`section: "community"` の2件、`updatedAt`）
- `public/index.html`（生成したカード、上部ナビの COMMUNITY、ABOUT の1文、版数）
- `public/assets/index.css`、`public/assets/index-page.js`（節・バッジ・運営者リンク、事前出力が無いときの組み立て）
- `tools/validate-tools.js`、`tools/build-seo.mjs`、`tools/check-static-assets.mjs`
- `public/sitemap.xml`・`tools/seo-lastmod.json`（入口の `lastmod` だけ。外部URLは入れていない）
- `docs/site-index.md`、`docs/project-structure.md`、`PROJECT_CONTEXT.md`
- `docs/ai/screenshots/2026-12-03-community-tools/`（本人確認用の入口のスクリーンショット）

### 変更内容

@sangasupporter が運営する「サンガスタジアム・座席案内メーカー」「チャント練習」を、現役のグリッドと ARCHIVE のあいだの
「サポーター仲間のツール」（`#community`）に載せた。掲載の了承は依頼者が得ている。見た目の最終確認は本人がスクリーンショットで行う。
相手サイトの画面・ロゴ・画像はリポジトリに入れていない。色面は `#1d6b70` と `#8a5a14`。

上部ナビの COMMUNITY は幅560px以上だけに出す。スマートフォン幅では横に溢れた（430pxで28px、390pxで60px、320pxで90px）ため。

### 確認結果

- `npm run check` が成功
- 検証の効き目: community の `href` を `http://` にする・`?utm_source=x` を付ける・自サイトにする、`profileUrl` を twitter.com にする、
  `operator` を消す、live の `href` を外部URLにする、カード内にデータに無い外部 `href` を足す、運営者のリンクを消す、のそれぞれで
  `validate-tools.js` か `check-static-assets.mjs` / `build-seo.mjs --check` が落ちることを確かめて戻した
- Chromium（ローカル配信）: 幅320〜1366で横溢れなし、JavaScript 無効でも節・2件・運営者リンク・「外部サイト」が見える、
  事前出力を外したHTMLでも組み立て結果が「現役7件 → community 2件 → archive 2件」で現役に外部サイトが混ざらない、`<a>` の入れ子なし

### 未確認項目

iPhone Safari 等の実機表示。本人の最終確認。

### 残課題

本人確認後の文言修正、マージと本番反映（依頼者の明示が必要）。英語版・韓国語版ガイドへの案内は別判断。

### 人間が確認すべき点

スマートフォン幅で上部ナビに COMMUNITY を出さない判断。節の見出し・説明・色。

## 2026-12-02 場内の催しの「配布時間」を読む

### 変更ファイル

- `tools/news-kinds.js`（`HAPPENING_LABELS` に `配布時間` `抽選券配布時間` `設置時間` を足し、同じ行の形 `HAPPENING_LABEL_INLINE` を足した）
- `tools/parse-news-times.js`（`readHappening()` が次の行と同じ行の両方を読む）
- `tools/generate-calendar-events.js`（コメントだけ）
- `tools/fixtures/news-articles/90024.html`〜`90028.html`、`tools/fixtures/news-happening.sample.csv`、`tools/fixtures/news-happening-times.sample.csv`（すべて作り物）
- `package.json`（`check:news` に1本足した）
- `docs/supporter-timeline-design.md`（「ラベルは直前の行か、同じ行に来る」、現在地の表）

### 変更内容

記事22142（12/19 岡山戦）と22136（12/13 千葉戦）の「配布時間」が news-times に出ていなかった。
回帰ではなく、催しのラベル辞書に `配布時間` が無かったための取りこぼし。22142 は表なので、
本文にすると `配布時間10:00～` とラベルと時刻が同じ行になり、辞書に足すだけでも読めなかった。

`bodyLines()` の改行規則は変えず、`readHappening()` の中で同じ行の形を読むようにした。
`受渡時間`・`当選発表`・`受付時間`・`販売時間` などは入れていない。種類・スラグ・ラベル（「催しの開始」）・型は変えていない。

### 確認結果

- `npm run check` が成功。`check:news` は新しい作り物6行と一致する。同じ行の読み取りを止める、`受付時間` を辞書に足す、の2つの改変でそれぞれ落ちることを確かめた
- 公式への dry-run（2026-12-02、作業用ディレクトリのみ。ワークフローは起動していない）。一覧5ページと本文13本を同じ入力にして、修正前と修正後のパーサを比べた。
  増えたのは `news-22136-sec19-happening-1130`（2026-12-13 11:30）と `news-22142-sec20-happening-1000`（2026-12-19 10:00）の2行だけ
- 生成した公開JSONの差分は、この2件（「千葉戦 催しの開始」「岡山戦 催しの開始」、`event` / `information`、`calendar_sequence: 0`）の追加だけ。既存のイベントは1件も変わらない。
  `timeline.ics` は修正前と同一、`timeline-events.ics` は2件の `VEVENT`（`SEQUENCE:0`・`CONFIRMED`）が増えただけ

### 未確認項目

次の定期同期での実際の取り込み結果。news-times・公開JSON・ICSはこのPRに含めていない。

### 残課題

冠デー（22143・22144）、フレンズ広場の `日時`（22168・22151）、括弧付きの `＜設置時間＞`（22019）は拾わない。種類やラベルを広げるかは別判断。

### 人間が確認すべき点

カレンダー上の題は「催しの開始」のまま。同じ 10:00 に配布とブースが重なるため1件に畳んでいる。

## 2026-11-24 チェックイン日が今日以前の泊は、ホテル候補を取り直さない

### 変更ファイル

- `tools/hotels/build_match_hotels.py`
- `tools/hotels/check_keep_past_nights.py`（新規）
- `package.json`（`check:away`）
- `docs/hotels-operation-flow.md`、`docs/hotels-data-schema.md`、`tools/hotels/README.md`

### 変更内容

#410（2026-11-23 17:32 JST の週次取得）で、ACL MD5 浦項戦（acl-md5、2026-11-24、サンガスタジアム）の前泊が8件から4件になった。前泊のチェックインがその日だったため。VacantHotelSearch は取得時点の空室しか返さない。

Kou の判断で、チェックイン日が今日（Asia/Tokyo の暦日）以前の泊は API を呼ばず、前回の公開JSONのリストを残すことにした。取り直すのは今日より先の泊だけ。前泊と当日泊は別々に判定する。

- 判定は `keeps_previous()`、前回を読むのは `load_previous()` / `previous_night()`、1泊ぶんの取り直しと前回の採用は `night_hotels()`。`build_one()`（国内アウェイ）と `build_home()`（ホーム）の両方から呼ぶ。基準日は既存の `--today`（無ければ実行時の JST の日付）で、対象試合の選定と同じ値。
- 前回が使えないとき（ファイルが無い、配列が無い、前回のチェックイン日が今回と違う）は0件。宿を作らない。前回0件は0件のまま残す。
- 2泊とも残すときはファイルを書き直さず、`meta.updated_at` も変えない。索引の `meta.updated_at` は、どれか1試合でも取り直したときだけ進める。
- 公開中の `public/data/hotels/` と `hotel-index.json` は取り直していない。acl-md5 の前泊4件も戻していない。

### 確認結果

- `python3 tools/hotels/check_keep_past_nights.py` が通る（`npm run check:away` から呼ぶ）。実APIは呼ばず、`search()` を差し替えて呼ばれた日付を数える。書き出しは一時ディレクトリ。
- ホームとアウェイの両方で、次の場合を見る。
  - 今日の泊が残る
  - 過去の2泊が残る（APIを呼ばず、ファイルも索引も変わらない）
  - 未来の2泊は取り直す
  - 前回が無いと空になる
  - 日付がずれていると前回を使わない
  - 前回0件は0件のまま
- `main()` からは、公開中の acl-md5 の写しで、`--today 2026-11-25`（2泊とも残す）と `--today 2026-11-23`（前泊4件を残し、当日泊だけ取り直す）を確かめた。
- `npm run check` は終了コード 0。

### 未確認項目

- 実APIでの週次実行（`hotels-sync.yml` は起動していない）。次の月曜の週次で、試合前日にあたる試合があればログに「取り直していない」が出るはず。

### 残課題

- 泊ごとの取得時刻は持っていない。前泊と当日泊で取得日が違うことを画面で示す必要が出たら、別PRで検討する。

### 人間が確認すべき点

- 前回が無い今日以前の泊を「0件」として書く扱いでよいか（指示どおり。宿は作らない）。

## 2026-11-24 acl-md8 の会場の出典を公式特設サイトに戻す

### 変更ファイル

- `public/data/matches.json`（acl-md8 の `source_url`・`source_checked_at`・`updated_at`、`meta.updated_at`）
- 生成物: `public/data/calendar-events.json`、`public/timeline.ics`、参照の版数、`experiments/supporter-timeline/calendar-events.sample.json`
- `docs/source-and-license.md`、`docs/schedule-audit.md`

### 変更内容

ACL MD8 ポートFC戦（2027-02-16 19:00）の出典を、2026-11-11 に使ったX投稿から京都サンガ公式のACL特設サイト https://www.sanga-fc.jp/acle26-27 に戻した。確認日は 2026-11-24。会場名と日時は変えていない。X投稿は注記や別の欄に移さず、出典の経緯は `docs/source-and-license.md` の「以前の出典」に残した。

2026-11-24 の特設サイトの表示は、MD8「2.16 TUE 19:00（※日本時間）」、会場「パトゥム・ターニー・スタジアム（タイ）」、ポートFC、アウェイ。`matches.json` は #391 の表記「パトゥムターニー・スタジアム（True BGスタジアム）」のまま。

2026-11-11 の残課題「京都サンガ公式が会場を直したら、`source_url` を公式のページに戻す」は、これで済んだ。

### 確認結果

#415（同期）と #413（同期時点のガードなど）のマージ後の main に載せ直し、`npm run generate:timeline` で作り直した。そのあと `npm run check` は終了コード 0。件数は main と同じで、`calendar-events.json` 221件、`public/timeline.ics` 147件、`public/timeline-events.ics` 20件、`matches.json` 53件。`public/timeline-events.ics` に差分はない。生成物で変わったのは次のとおり。

- `match-acl-md8` の `source_url`・`source_checked_at`
- `calendar_sequence` の 2→3（`source_url` はカレンダーに出る項目なので上がる）
- `calendar_last_modified` / LAST-MODIFIED が同期時点（2026-11-24T05:45:41Z）になった
- ICSの SEQUENCE と DESCRIPTION の URL
- `timeline.ics` の DTSTAMP（最新の更新時刻に連動）
- 参照の版数

題・開始・終了は変わっていない。公開物に ThaiFootballs の URL は残っていない。

### 未確認項目

なし。

### 残課題

取り込みの下書きPR（https://github.com/koteikara/Sanga/pull/411 など）は、`match-acl-md8` の出典がX投稿のまま。このPRのあとにマージするときは、main の `matches.json` から作り直して確かめる。

### 人間が確認すべき点

会場名の表記を特設サイトに合わせるか（中黒の位置と括弧内が違う）。変えるなら別のPR。マージと本番反映は別作業。

## 2026-11-17 ニュースの入会期間を応募締切にしない

### 変更ファイル

- `tools/parse-news-times.js`（締切の年、入会期間の除外）
- `tools/news-kinds.js`（入会期間は締切にしない、という注記）
- `tools/fixtures/news-deadline.sample.csv`、`tools/fixtures/news-deadline-times.sample.csv`
- `tools/fixtures/news-articles/90016.html` から `90023.html`
- `package.json` の `check:news`
- `docs/supporter-timeline-design.md`、`PROJECT_CONTEXT.md`

### 変更内容

記事22119の「2026年9月30日(水)23:59までにご入会(決済完了)」を、応募の締切 `2027-09-30T23:59:00+09:00` にしていた。入会期間の行は出さない。本文に年があればその年を変えない。年が無い月日を翌年にするのは、翌年のその日が公開日から45日以内のときだけ。同じ行の期間が年をまたぐときは、その範囲から年を決める。

題の「プレゼント」で記事の種類が「応募・抽選」になることは変えていない。種類が付いても、入会期間からはイベントを出さない。

`docs/sheets/*.current.csv` と `public/data/calendar-events.json` は手で直していない。次の取り込みが作り直す。

### 確認結果

`npm run check:news` は終了コード 0。既存の `news-times.sample.csv` は12件のまま。新しい `news-deadline-times.sample.csv` は7件で、90016（入会期間）は行が無い。90017（「本日～11/19(木)12:00」、公開日2026-11-16）は `2026-11-19T12:00:00+09:00`。

`npm run check:static` は終了コード 0。`check:timeline:public` を含む。公開JSONは変えていないので、生成結果との一致も通った。

### 未確認項目

- 次の `ticket-sales-sync` を動かすと、22119の締切イベントが消えること。このPRでは取り込まない。
- 45日の幅で、12月上旬より前の記事が書く1月の締切を翌年と読まないこと。行の中に年があれば、そちらを優先する。

### 残課題

- 下書きPR #401 の生成データは、このブランチでは直していない。修正を main に入れたあとの取り込みで消える。

### 人間が確認すべき点

- 45日という幅でよいか。12月20日公開の「1月5日」は2027年、11月16日公開の「9月30日」は2026年のまま。
- 記事の種類「応募・抽選」は題の「プレゼント」のまま残る。画面の案内リンクは公式カテゴリ（試合情報）を出すので、種類の文字列はタイムラインの見出しには出ない。

## 2026-11-16 英語版・韓国語版ホーム観戦ガイドに訪日客向けチケット案内を足す

### 変更ファイル

- `public/home-en.html`、`public/home-ko.html`（`.home-ticket` を2件追加）
- `public/assets/home.css`（長いボタン文言が折り返す指定だけ）
- `public/home.html`（共有 CSS の `?v=` だけ。表示は変えていない）
- `public/sitemap.xml`、`tools/seo-lastmod.json`（英語版・韓国語版の lastmod）
- `docs/hotels-operation-flow.md`、`docs/site-index.md`、`docs/source-and-license.md`、`PROJECT_CONTEXT.md`

### 変更内容

PR 表記の下にあるクラブ英語チケット案内の隣に、次の公式リンクを足した。utm などのトラッキング用クエリは付けていない。アフィリエイトリンクは足していない。韓国語の「(영어)」は狭い幅で途中改行しないよう `span.keep` で囲んだ。

- https://quick.pia.jp/kyotosanga_en/
- https://www.jleague.jp/en/special/clubtickets-lp/

外部リンクの属性は既存と同じ `target="_blank"` `rel="noopener noreferrer"`。

### 確認結果

2026-11-16 に3つの URL を開き、いずれも 200 だった。ぴあと J.LEAGUE は転送なし。クラブ英語ページは末尾スラッシュなしの URL のまま。

`npm run check:static` は終了コード 0。`npm run check:seo` を含み、`sitemap.xml` の `lastmod` は英語版・韓国語版が 2026-11-16、日本語版は 2026-11-14 のまま。

ヘッドレス Chromium で英語版・韓国語版を幅 320px・390px・760px で開き、3つのリンクがチケット案内に出ることを確認した。760px ではボタンと補足が横に並び、320px ではボタン文言が枠内で折り返す。実機のタップと、外部サイトを開いたあとの購入操作までは見ていない。

ネイティブ確認後の文言でも `npm run check:static` は終了コード 0。幅 320px（CSS ピクセル）ではページの横スクロールはなく、ぴあのボタンは1行、J.LEAGUE のボタンは「(영어)」が途中で割れずに折り返す。

韓国語の表示文言は、2026-11-16 にネイティブ確認を受けて直した。ぴあのボタンは「티켓피아에서 예매 (영어)」、補足は「교토 산가 티켓을 영어로 예매할 수 있는 페이지입니다。」。J.LEAGUE のボタン「일본 방문객을 위한 J리그 티켓 안내 (영어)」は変更なし。補足は「일본을 방문해 경기를 직관하려는 분들을 위한 J리그 공식 안내입니다。」。読み上げ用の aria-label も、確認後のボタン文言に「새 탭에서 열림」を足した形にそろえた。

### 未確認項目

- iPhone Safari などの実機。

### 残課題

- 本番デプロイはこの作業ではしない。

### 人間が確認すべき点

- 英語のボタン文言が意図どおりか。
- 下書きのままにする。マージと本番反映は別判断。

## 2026-11-13 サンガ色を公式クラブカラーに合わせる

### 変更ファイル

- 公開CSS/JS: `public/assets/index.css`、`style.css`、`timeline.css`、`away.css`、`home.css`、`calendar.css`、`calendar.js`
- データと入口: `public/data/tools.json`、`public/index.html`
- favicon: 公開HTML一式と `experiments/site-index/prototype.html`
- 版数と sitemap: `tools/seo-lastmod.json`、`public/sitemap.xml`、参照の `?v=`
- 文書: `docs/source-and-license.md`、`docs/site-index.md`、`docs/dense-schedule-calendar.md`、`docs/supporter-timeline-design.md`、`PROJECT_CONTEXT.md`

### 変更内容

共有しているサンガ色 `#7b0064` を、Jリーグ公式ブランドガイド 2026/27 の京都サンガF.C. Primary `#72246C` にした。Secondary は無く、グラデーションの暗側 `#450041` は置いていない。同じ色の `rgba(123,0,100,…)` は `rgba(114,36,108,…)` にした（年間スケジュールの表示切替・絞り込み、ホーム観戦ガイドの読み込み前の面）。favicon の `#5b2d7e` も同じ Primary にした。

変えていないもの: 背番号タイル地色 `#750069`、`--purple-deep` / `--purple-lit`、ネビュラ、ツールごとの別アクセント、プロトタイプCSSに残る `#7b0064`。

### 確認結果

`TZ=UTC npm run check` は終了コード 0。
`#72246C` と `#FFFFFF` のコントラスト比は 9.614:1（約 9.6:1）。
ブランドガイドのページを 2026-11-13 に開き、京都サンガＦ.Ｃ. の Primary が `#72246C`、Secondary が無く、グラデーションが `#72246C` から `#450041` であることを確認した。
変更前後の画面は、入口、年間スケジュール、タイムライン、ホーム観戦ガイド、アウェイ遠征ガイド、過密日程カレンダーを幅 430px で撮った。

### 未確認項目

- ブランドガイドの利用条件。色の数値以外は複製していない。許諾としては未確認。
- iPhone Safari などの実機。

### 残課題

- `experiments/site-index/` と `experiments/supporter-timeline/` の `#7b0064` は、当時のプロトタイプとして残している。
- 本番デプロイはしていない。

### 人間が確認すべき点

- 変更前後のスクリーンショットで、日付の帯・J1・サムネイルの地が意図した紫か。
- このPRは下書きのままにする。マージと本番反映は別判断。

## 2026-11-13 天皇杯R16の一般販売開始を手入力する

### 変更ファイル

- `docs/sheets/home-sales.manual.csv`（新設。`sec41` を1行追加）
- `tools/generate-calendar-events.js`（`--home-sales-manual`。公式とJリーグチケットより優先する）
- `tools/validate-calendar-events.js`（8件規則をJ1とACLのホーム戦に限る）
- `tools/check-home-sales-merge.js` と `tools/fixtures/home-sales.manual.sample.csv`
- 生成物: `public/data/calendar-events.json`、`public/timeline.ics`、参照の版数
- `docs/supporter-timeline-design.md`、`docs/project-structure.md`、`AGENTS.md`

### 変更内容

天皇杯ラウンド16 サンフレッチェ広島戦（`sec41`、2026-12-09 19:00、サンガスタジアム、ホーム）の
チケット発売が、京都公式の案内（https://www.sanga-fc.jp/news/detail/22015 、11/10追記）と
JFAのチケットページ（https://www.jfa.jp/match/emperorscup_2026/ticket.html ）に出た。
11/14(土) 13:00 から発売開始。終了日時と会員先行は書いていないので入れない。
天皇杯はJFAが売るため、Jリーグチケットのホーム節にも公式の販売スケジュールにも載らず、
日次の取り込みでは拾えない。ホーム戦用の手入力CSVを新設し、アウェイの手入力と同じく
取り込み対象外にした。

検証の「1試合8件」は、クラブの販売スケジュールで売るJ1とACLのホーム戦に限る。
天皇杯は段階の構成が違うので、分かっている段階だけを入れる。

### 確認結果

`TZ=UTC npm run check` は終了コード 0。公開イベントは 219 件から 220 件になった。
`ticket-sec41-general` は `starts_at: 2026-11-14T13:00:00+09:00`、`ends_at` は既存どおり開始から15分、
`date_precision: datetime`、出典は https://www.sanga-fc.jp/news/detail/22015 。
`public/timeline.ics` は 146 件から 147 件。`DTSTART` は `20261114T040000Z`（13:00 JST）。
`public/timeline-events.ics` は変更なし（当日の予定用で、この発売は入らない）。


### 未確認項目

なし。

### 残課題

なし。

## 2026-11-13 ブリーラム戦のアウェイ席一般発売を手入力する

### 変更ファイル

- `docs/sheets/away-sales.manual.csv`（`acl-md6` を1行追加）
- `tools/generate-calendar-events.js`（公式が日付だけのとき `date_precision: date` にする）
- `public/assets/ics.js`（終日の DATE を常にJSTの暦日で書く）
- 生成物: `public/data/calendar-events.json`、`public/timeline.ics`、`public/timeline-events.ics`、参照の版数
- `docs/supporter-timeline-design.md`

### 変更内容

Issue #376。京都公式の案内（https://www.sanga-fc.jp/news/detail/22105 、2026-11-13）に、
ACL Elite MD6 ブリーラム戦のアウェイ席前売が出た。11/24 からオンラインのみ、当日の売場販売なし、
3260席の自由席（エリア指定）、大人500バーツ、購入先は https://brutdticket.online/ 、開門は現地17:15。
終了日時は書いていないので入れない。案内の「11/24(木)」は、2026-11-24 が火曜なので曜日の誤記。日付は11/24のまま採る。

開始時刻が無いので、`starts_at` に 12:00 などを足さない。CSVは `2026-11-24` だけにし、生成は終日（時刻未定）にする。

終日ICSの日付は、これまでCI（UTC）で作ると1日前になっていた。`toDateStamp` をJSTの暦日に直し、
日程だけの試合（天皇杯・神戸戦など）のフィード日付も正しい日に揃える。墓標（すでにCANCELLED）の日付は、
前回のフィードから持ち越す。

### 確認結果

`TZ=UTC npm run check` は終了コード 0。公開イベントは 218 件から 219 件になった。
`ticket-acl-md6-away` は `starts_at: 2026-11-24T00:00:00+09:00`、`ends_at` 空、`date_precision: date`。
`public/timeline.ics` は 146 件。`ticket-acl-md6-away` の `DTSTART;VALUE=DATE` は `20261124`。
日程だけの試合（天皇杯・神戸戦）の終日日付も、JSTの暦日に直っている（例: `match-sec42` は `20261223`）。
購読側に日付の訂正が届くよう、これら4件（`match-sec42` / `sec43` / `sec44` / `sec38`）の `calendar_sequence` を 1 から 2 に上げた。墓標4件の日付と版は前回のまま。
`node tools/report-away-gaps.js --today 2026-11-13` は穴なし（acl-md6 を挙げない）。

### 未確認項目

公式案内の曜日表記が後から直るかどうか。

### 残課題

なし。

### 人間が確認すべき点

ブリーラム戦の行が公式案内と一致しているか。時刻を補っていないか。終日ICSの日付がJSTの暦日になっているか。

## 2026-11-11 acl-md8 の会場をパトゥムターニー・スタジアムへ

### 変更ファイル

- `public/data/matches.json`（acl-md8 の会場・出典・確認日）
- 生成物: `public/data/calendar-events.json`、`public/timeline.ics`、`public/timeline-events.ics`、参照の版数、`experiments/supporter-timeline/calendar-events.sample.json`
- `docs/schedule-audit.md`、`docs/source-and-license.md`

### 変更内容

ACL MD8 ポートFC戦（2027-02-16 19:00）の会場を、タマサートスタジアムからパトゥムターニー・スタジアム（True BGスタジアム）に変えた。日時は変えていない。正本は `matches.json`。`docs/sheets/schedule.initial.csv` は 2026-06-22 時点のスナップショットなので触っていない。

出典は、ポートFC公式とAFC公式に変更ページが見つからなかったため、指定のX投稿にした。住所と座標は確認できていないので足していない。

### 確認結果

`npm run generate:timeline` のあと `npm run check` は終了コード 0。`calendar-events.json` のイベントは 218 件のまま。`match-acl-md8` の題は新しい会場名、開始は `2027-02-16T19:00:00+09:00`。`public/timeline.ics` は `tools/build-ics-feed.js --check` で生成結果と一致（145件）。`public/` に「タマサート」「Thammasat」は残っていない。

日程カードの会場は、2列表示だと省略される。幅360pxの電話枠で、新しい会場名は「パトゥムターニー…」、既存の「大田ワールドカップスタジアム」も同じ省略。枠からはみ出さない。読み上げ用の名前とタイムラインの題には全文が入る。

### 未確認項目

X投稿の本文は、この環境では取得できなかった（ページは403、投稿APIは課金スコープ不足）。URLは依頼で指定されたものを使った。

### 残課題

京都サンガ公式が会場を直したら、`source_url` を公式のページに戻す。ポートFC公式かAFC公式の変更ページが見つかったときも同じ。

2026-11-24 に済んだ。京都サンガ公式のACL特設サイトに戻した（上の「2026-11-24 acl-md8 の会場の出典を公式特設サイトに戻す」）。

開いている取り込み下書き PR #390 は `calendar-events.json` だけを変えていて、題が旧会場のまま。このPRのあとにそのままマージすると、公開カレンダーの題が戻る。`matches.json` は触っていないので、マージ前に main の試合データから作り直す。

### 人間が確認すべき点

会場名の表記と、出典がX投稿であることの可否。マージと本番反映は別作業。

## 2026-10-27 公開ページのCLSを下げる

### 変更ファイル

- `public/away.html`、`public/home.html`、`public/sanga202627season.html`、`public/timeline.html`、`public/squad.html`
- `public/assets/away.css`、`home.css`、`style.css`、`timeline.css`、`squad.css`
- `public/assets/away-guide.js`、`home-guide.js`、`app.js`、`timeline.js`、`squad-builder.js`
- `PROJECT_CONTEXT.md`、`docs/display-modes.md`、`docs/squad-builder.md`、`docs/hotels-operation-flow.md`、`docs/supporter-timeline-design.md`

### 変更内容

空の箱にJSONを描くとき、下の注記やフッターがまとめて下がっていた。描画後の高さに近い `min-height` を、空のあいだ（`:empty`）かホテルの取得が終わるまで（`.is-loading`）だけ置く。

日程ページの約77pxは、カードが無い段階で `applyScheduleFilter()` が「該当する試合はありません」を出していた。カードが無いあいだは出さない。

アウェイ遠征ガイドの `affiliates.json` と `away-guide.json` は `Promise.all`。ホーム観戦ガイドは案内・提携・日程・ホテル索引を同時に取り始める。`?v=` 付きの `fetch` は `cache: "no-store"` をやめた。`data/hotels/*.json` は版数が無いので `no-store` のまま。各ページの先頭JSONは `preload`（`as="fetch"`、`crossorigin="anonymous"`）。

スカッドの見出し画像は、モダンが1800×600、ほかの6枚が1920×600。`width` / `height` と `aspect-ratio` をその比にした。フォーメーション17ボタンは、パネル幅ごとの行数で空の高さを予約する。試合行（`#sq-subtitle`）の見本「第10節 vs ○○」は初期化で消えていたので、HTMLからは空にしてある。

高さの数値は2026-10-27、Chromium、初期状態（日程は2列・通常カード）。試合が減る、月が替わる、表示列を保存している、とずれる。

### 確認結果

`npm run check` は終了コード0。

CLSはローカルの `public/` を Chromium（Playwright）で測った。キャッシュ無効、遅延400ms・上下400kbps、CPU 4倍。値は `layout-shift`（`hadRecentInput` でないもの）の合計。修正前の同じ条件と比べた。

| ページ | 390×844 前 | 後 | 1366×900 前 | 後 |
| --- | --- | --- | --- | --- |
| away.html | 0.530 | 0 | 0.219 | 0 |
| sanga202627season.html | 0.400 | 0 | 0.106 | 0 |
| timeline.html | 0.498 | 0.000 | 0.178 | 0.000 |
| home.html | 0.325 | 0 | 0.231 | 0 |
| squad.html | 0.209 | 0 | 0.072 | 0 |

360×800では、日程が 0.473 → 0、スカッドが 0.213 → 0。タイムラインに残るずれは約2pxで、スコアは 0.00004 前後。各JSONは1回だけ取っている（preloadと `fetch` の二重取りは無し）。ホテルJSON（`sec14.json`、`acl-md3.json`）も1回。描画後の画面に、空の骨格は残っていない。

### 未確認項目

iPhone Safari の実機。`npm run check:squad:browser` は手元のCI用ブラウザ一式が無いため未実行。

### 残課題

予約した高さはデータが変わるとずれる。表示列を1・3・4列で保存している人の日程ページは、2列の高さのまま開く。

### 人間が確認すべき点

アフィリエイト（A8・楽天）のリンクとPRの札が、これまでと同じ位置に出るか。高さの予約が、描画後に余白として残っていないか。

## 2026-10-27 公式サイトからの取得を一時停止

### 変更ファイル

- `.github/workflows/ticket-sales-sync.yml`
- `tools/build-import-pr-body.js`、`tools/fixtures/import-pr-body/paused.expected.md`、`package.json`
- `AGENTS.md`、`PROJECT_CONTEXT.md`、`docs/project-structure.md`、`docs/supporter-timeline-design.md`

### 変更内容

公式サイト（sanga-fc.jp）は販売スケジュールが画像だけで、ニュース一覧はトップへ転送される。日次ジョブが毎日失敗し、Issue #322 に連続失敗が積み上がっていた。

スイッチは `PAUSE_OFFICIAL_SANGA_FETCH`。既定は `true`。`true` のあいだは販売スケジュールの取得・解析と公式の案内の取り込みを実行しない。既存の `ticket-sales.current.csv` と案内のCSVは触らない。失敗には数えない。再開は同じ変数を `false` にする。`false` 以外は停止のまま。

Jリーグチケット（ホーム掲載、ホームの販売日時、アウェイ席）、公開JSONの生成、検証、下書きPR、滞りのIssueは続ける。取り込みPRの本文は、停止中の公式の段を「失敗しました」ではなく「一時停止しています」と書く。

### 確認結果

`npm run check` は成功（`check:static` と `check:squad`。`check:import-pr-body` に停止中の本文の突き合わせを足した）。

### 未確認項目

この環境の `gh workflow run` は HTTP 403（Resource not accessible by integration）で、`workflow_dispatch` を起動できなかった。2026-10-15 の記録と同じ制限。停止中にジョブが成功することは、ランナーでは未確認。

### 残課題

公式サイトが戻ったら `PAUSE_OFFICIAL_SANGA_FETCH` を `false` に戻す。表が画像のまま戻しても、解析は失敗してジョブは赤くなる（停止前と同じ）。

### 人間が確認すべき点

停止中の取り込みPRに「一時停止しています」と出ること。Jリーグチケット側の失敗は、いままでどおりジョブを赤くすること。

## 2026-10-15 公式サイトの中間証明書と、ハノイ戦のアウェイ発売

### 変更ファイル

- `tools/certs/cybertrust-japan-sureserver-ca-g4.pem`、`tools/check-sanga-ca.js`
- `tools/fetch-ticket-sales.js`、`tools/fetch-news-list.js`、`tools/fetch-news-articles.js`、`tools/parse-ticket-sales.js`
- `.github/workflows/ticket-sales-sync.yml`
- `docs/sheets/away-sales.manual.csv` と、そこから作り直した公開のタイムラインデータ
- `docs/supporter-timeline-design.md`、`docs/project-structure.md`、`docs/source-and-license.md`、`PROJECT_CONTEXT.md`

### 変更内容

Issue #322。`www.sanga-fc.jp` は葉だけを送る。中間証明書（Cybertrust Japan SureServer CA G4、SHA-256 はサイバートラストの公開値と一致）を同梱し、`NODE_EXTRA_CA_CERTS` で読む。TLS検証は切っていない。

同じ日に `/ticket/schedule` はトップへ302していた。取得先は `https://www.sanga-fc.jp/news/detail/ticketschedule/`。中身は販売スケジュールの画像だけで、表（`schedule__list`）は無い。解析はそのHTMLではCSVを書き換えず失敗する。ワークフローはそこが失敗してもアウェイと案内へ進み、ジョブの最後で失敗にする。`/news` もトップへ302する。記事URLは開く。一覧の取得はトップへ落ちた応答を保存しない。

Issue #317。`acl-md4`（11/3 ハノイ戦）の一般発売を `away-sales.manual.csv` に1行足した。出典は `https://www.sanga-fc.jp/news/detail/21479`（2026-10-15に本文を確認。記事の更新日は2026-10-12）。

### 確認結果

中間証明書なしの `fetch` は `UNABLE_TO_VERIFY_LEAF_SIGNATURE`。PEM を `NODE_EXTRA_CA_CERTS` に渡すと販売スケジュールの案内記事が取れる。`openssl verify -untrusted` は `OK`。

### 未確認項目

`gh workflow run` は HTTP 403（Resource not accessible by integration）で、この環境から `workflow_dispatch` を起動できなかった。手元では同じ `NODE_EXTRA_CA_CERTS` で `node tools/fetch-ticket-sales.js` が終了コード 0 だった。

### 残課題

販売スケジュールの表が画像のあいだ、`ticket-sales.current.csv` は自動更新できない。ニュース一覧 `/news` が戻るまで、一覧の差分も取れない。

### 人間が確認すべき点

ハノイ戦の行が、公式記事の前売（10/15 12:00〜10/19 23:59、席種B8-T1、1500円+手数料220円、当日券なし）と一致しているか。

## 2026-09-08 ミニマップを広い画面で広げ、月の目盛りを足す

### 変更ファイル

- `public/assets/calendar.css`、`public/assets/calendar.js`、`public/calendar.html`（版数）
- `docs/dense-schedule-calendar.md`

### 変更内容

広い画面でシーズン全体を一度に見る手段として、カレンダー本体の多段組ではなくミニマップを
広げる方を採りました（依頼による）。多段組の狙いは「一望」で、それは元からミニマップの役目です。
リストの構造を変えずに済み、多段組で噛み合わなくなるミニマップを隠す必要もありません。

2つです。

1. **幅700px以上でミニマップを26px→76pxにする。** メディアクエリ1つで、狭い端末は26pxのまま
   変わりません。`.stage` は flex なので、その分リストが668px→594pxになります。相手名の省略は
   幅390px以上で0件のままです。
2. **56px以上あるときだけ月の目盛りを出す。** 月初の行と先頭行に「8月」〜「6月」を左端へ重ねます。
   帯の色に直接載せると読めないので、`rgba(251,250,252,.88)` の地を敷いてから字を置きます。
   26pxでは「10月」が入らないので出しません。`minimapRows` に `month` を持たせ、`draw()` で
   今日の線より先に描いて、今日が上に来る順にしています。

### 確認結果

`npm run check` は終了コード0。Chromium（Playwright）で幅320/390/430/768/1280/1920pxを測りました。

| 幅 | ミニマップ | リスト | 横あふれ | 相手名の省略 |
| --- | --- | --- | --- | --- |
| 320px | 26px | 264px | 0px | 2件 |
| 390px | 26px | 334px | 0px | 0件 |
| 430px | 26px | 374px | 0px | 0件 |
| 768px以上 | 76px | 594px | 0px | 0件 |

幅430px以下は変更前と同じ数値です。JSエラーはありません。

キャンバスの画素を直接読み、上端から下端（`#edeae3`）まで塗られていることを確認しました。
要素スクリーンショットの下端に暗い帯が写るのは、ミニマップが画面下（1038px）まで伸びていて
Playwrightが継ぎ足し撮影するときの写り込みで、実物ではありません。

### 未確認項目

- 実機（iPhone Safari・Android Chrome）。狭い端末では26pxのまま何も変えていないので、
  影響を受けるのはタブレットとPCだけです。

### 人間が確認すべき点

- 76pxが広すぎないか。リストが594pxに減るのとの釣り合い。
- 月の目盛りの地（`rgba(251,250,252,.88)`）が、その行の帯の色を隠しすぎないか。
  月初の1行だけなので影響は小さいはずですが、好みの分かれるところです。

## 2026-09-08 過密日程カレンダーのプロトタイプを畳む

### 変更ファイル

- `experiments/dense-schedule-calendar/`（削除。README・prototype.html/css/js の4件）
- `AGENTS.md`、`docs/dense-schedule-calendar.md`、`docs/source-and-license.md`

### 変更内容

公開して見え方が固まったので、依頼を受けてプロトタイプを畳みました。

畳む理由は取り違えです。プロトタイプの見出しは公開版と同じ「過密日程カレンダー 2026/27」で、
`experiments/` は GitHub Pages に配信されます。直前のPRで「検証用の非公開ページです」を消したため、
画面上で見分ける手がかりがタブのタイトルと `noindex` だけになっていました。

参照元を3か所直しました。

- `AGENTS.md` の文書索引から `experiments/dense-schedule-calendar/README.md` を外す
- `docs/dense-schedule-calendar.md` の冒頭を、畳んだ旨と `87ebefc` までのgit履歴から取り出せる案内に差し替え、
  関連文書の一覧からプロトタイプのREADMEを外す
- `docs/source-and-license.md` の祝日データの所在を
  `experiments/dense-schedule-calendar/prototype.js` から `public/assets/calendar.js` へ付け替え

3つ目が肝心です。ここを直さないと、内閣府の祝日データを書き写した35件の正本が、消えたファイルを
指したままになります。付け替え先に35件あることを確認しました。

`docs/ai/WORKLOG.md` の過去の記録にある `experiments/dense-schedule-calendar/` は、そのときの
作業内容を書いた履歴なので直していません。

### 確認結果

`npm run check` は終了コード0。`public/` には手を入れていないので、公開ページに変化はありません。
`experiments/dense-schedule-calendar` を参照する箇所は、WORKLOGの履歴を除いて残っていません
（今回書いた「畳んだ」という記述2件のみ）。

### 残課題

- `docs/ui-prototype-workflow.md` に、公開後にプロトタイプを畳むかどうかの決めごとがありません。
  残っている5件（site-index・squad-builder・supporter-timeline・bench-emphasis・image-generation）は
  すべて公開済み機能のプロトタイプで、残すのが今の慣例です。今回だけ例外にしたので、
  方針として揃えるかどうかは別途決める必要があります。

### 人間が確認すべき点

- 他の5件も同じように畳むのか、過密日程カレンダーだけ畳むのか。

## 2026-09-08 「使い方」の折り返しを広い画面向けに直す

### 変更ファイル

- `public/calendar.html`、`public/assets/calendar.css`
- `experiments/dense-schedule-calendar/`（同じ変更を反映）
- `docs/dense-schedule-calendar.md`

### 変更内容

前の作業でシートを700pxに広げたとき、1行が長くなりすぎないよう本文に `max-width` を入れました。
これが逆効果でした。見出し・凡例・区切り線・閉じるボタンは668px幅いっぱいのまま、本文だけ約400pxで
折り返すので、右半分が縦長に空いて間の抜けた見た目になっていました（実機確認での指摘）。

`max-width` をやめ、本文を `column-width: 280px` の段組みにしました。`column-width` は段幅の
下限なので、入るだけ段を作り、2段になったあとは段が伸びて幅を使い切ります。メディアクエリが要らず、
狭い端末では1段のまま変わりません。

見出し・凡例・注記が段の切れ目でばらけないよう、まとまりごとに `.guide-block` で包んで
`break-inside: avoid` を掛けています。HTMLに包みの `<div>` を足したのはこのためです。

### 確認結果

`npm run check` は終了コード0。Chromium（Playwright）で幅320/390/430/640/768/1280/1920pxを測りました。

| 幅 | シート | 段 | 本文1行 | シート高さ |
| --- | --- | --- | --- | --- |
| 320px | 320px | 1段 | 288px | 743px |
| 390px | 390px | 1段 | 358px | 743px |
| 430px | 430px | 1段 | 398px | 760px |
| 640px | 640px | 2段 | 290px | 558px |
| 768px以上 | 700px | 2段 | 320px | 558px |

幅430px以下のシート高さ（743/743/760px）は変更前と同じで、スマートフォンの見え方は変わっていません。
広い画面ではシートが760px→558pxに縮み、シート内スクロールが消えました。JSエラーはありません。

ミニマップが追従しないという指摘もありましたが、再現しませんでした。Chromiumで幅390/1280px、
背の低い窓（1280×500）・背の高い窓（1280×1400）、「使い方」を開閉した後、月ジャンプの直後の
いずれでも `position: sticky` が効いて画面上端8pxに留まります。報告者が更新したところ追従したとの
ことで、HTMLの10分キャッシュ（GitHub Pagesの `max-age=600`）で古い版が出ていたものと見ています。

### 未確認項目

- 実機（iPhone Safari・Android Chrome）での段組みの見え方。狭い端末では1段のままなので、
  影響を受けるのはタブレットとPCだけです。

### 人間が確認すべき点

- 2段になったとき、左段が右段より少し長くなります。ブラウザの段揃えに任せているためで、
  気になるようならまとまりの並び順を変えると寄せられます。

## 2026-09-08 過密日程カレンダーを広い画面へ広げ、減速を感じられるようにする

### 変更ファイル

- `public/assets/calendar.css`、`public/assets/calendar.js`、`public/calendar.html`（版数）
- `experiments/dense-schedule-calendar/`（同じ変更を反映）
- `docs/dense-schedule-calendar.md`、`experiments/dense-schedule-calendar/README.md`

### 変更内容

実機確認で「イージングの変化を感じない」「PCが考慮できていない」という指摘を受けての2点です。

1. **幅の上限を430px→700pxにする。** `.screen` と `.guide` の `min(100vw, …)` の右側だけを
   変えました。430pxは年間スケジュール（`assets/style.css`）から引き継いだ数字ですが、あちらは
   画面そのものが共有画像の枠なので430pxである理由があり、画像化しないカレンダーには当てはまりません。
   `min()` のままなので幅430px以下の見え方は一切変わりません。
   「使い方」も同じ700pxにしたうえで、本文（`.guide-lead` / `.guide-note`）だけ `max-width` を
   入れました。700pxいっぱいに流すと1行が長すぎて、次の行の頭に目が戻れなくなるためです。
2. **速度カーブを easeOutCubic から easeInOutCubic に変え、上限を1300ms→2000msにする。**
   片側だけのカーブは最初のフレームが最速で、月ジャンプのような長距離だと出だしが一瞬で流れ、
   減速しているのかどうか読み取れませんでした。両側にすると加速と減速の対比が出ます。
   距離の係数も0.28→0.45にしています。

多段組は入れていません（「未確定・保留事項」に残しました）。幅を広げても縦10,168pxは変わらず、
PCのスクロール量を減らすには月ブロックを横に並べるしかありませんが、ミニマップが縦1本の代理として
描かれているため噛み合いません。今回は「幅を広げるだけ」という判断です。

### 確認結果

`npm run check` は終了コード0。Chromium（Playwright）で実測しました。

- 幅320/390/430pxの `.screen` 幅・ページ高さ・横あふれ・相手名の省略件数が、変更前と同じ。
- 幅768/1280/1920pxで `.screen` が700px、横あふれ0px、相手名の省略0件。
  月ジャンプは「今日」＋11か月が横スクロール無しで収まる（幅430px以下では従来どおり横スクロール）。
- 「使い方」を幅1280pxで開くと、シート700px・本文408px、横あふれ0px。
- 減速の実測（幅390px、8,837pxの移動）: 500ms→6%、750ms→21%、1,000ms→50%、1,250ms→78%、
  1,500ms→94%、1,750ms→99%、約2,000msで停止。変更前は500msで65%まで進んでいました。

### 未確認項目

- 実機（iPhone Safari・Android Chrome）での減速の速さと長さ。2,000msが長すぎないかは
  実際に触ってみないと分かりません。数値（`0.45` と上限 `2000`）だけで調整できます。
- 幅700pxで試合ボックスの `vs 相手` と右端の大会バッジの間が約450px空きます。
  Chromiumでは整列した列に見えますが、好みの分かれるところです。

### 残課題

- 広い画面の多段組（`docs/dense-schedule-calendar.md` の「未確定・保留事項」2番）。

### 人間が確認すべき点

- PCで開いたときの幅700pxが狭すぎないか、広すぎないか。
- 月ジャンプを押したときの2秒が待たされる感じにならないか。

## 2026-09-08 過密日程カレンダーに「今日」を足し、移動に減速をつける

### 変更ファイル

- `public/assets/calendar.js`、`public/assets/calendar.css`、`public/calendar.html`
- `experiments/dense-schedule-calendar/`（同じ変更を反映。ずれると次の検証で使えなくなるため）
- `docs/dense-schedule-calendar.md`、`experiments/dense-schedule-calendar/README.md`

### 変更内容

3つです。

1. **今日を日本時間で決めて強調する。**
   `new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" })` で `YYYY-MM-DD` を得ます。
   端末のタイムゾーンではなく日本時間にするのは、日程がJSTで、遠征先の時計だと暦がずれるためです
   （実測でロサンゼルスの端末は1日前）。判定は毎回ブラウザ側で走るので、HTMLがキャッシュされていても
   今日は正しく出ます。
2. **操作バーの先頭に「今日」を置く。** 押したときだけその日へ移動します。開いたときの自動移動は
   しません。`<a href="#today">` なので、JavaScriptが動かない環境でも素のアンカーとして着地します。
   シーズンの外では印もボタンも出ません。
3. **移動に減速をつける。** ブラウザ標準の `behavior: "smooth"` は速度カーブを変えられず、
   「最後に余韻を残して止まる」ができません。`requestAnimationFrame` で easeOutCubic を回す形にし、
   月ジャンプ・「今日」・ミニマップのタップを同じ動きに揃えました。

今日の印は、左の太線と枠を `currentColor` で描いています。明るい帯でも中2日以下の濃い帯でも
自動で読める色になります。色だけに頼らないよう「今日」の文字も添えます。ミニマップにも、
白で縁取った黒い線で位置を入れました。

`html { scroll-behavior: smooth }` は外しました。残すとブラウザ側の曲線と自前のアニメーションが
二重になって競合します。JavaScriptが動かないときの素のアンカー移動に備えて
`scroll-padding-top` は36pxへ上げ、貼り付く月見出しに隠れないようにしています。

### 確認結果

`npm run check` 全項目成功。`npm run fix:asset-versions` で版数を更新済み。

Chromium（幅320px・390px、`Asia/Tokyo`）で確認しました。

- 今日（2026-09-08）の行に `is-today` と「今日」の印が1つずつ付き、`id="today"` が1つだけ付く
- 操作バーの先頭が「今日」になり、押すと今日の行が画面上端から36pxの位置に来る
- ミニマップに今日の線が出る
- コンソールエラーなし

減速カーブの実測（8,820pxの移動）。後半ほど進みが小さく、余韻が出ています。

| 経過 | 進捗 |
| --- | --- |
| 500ms | 65% |
| 700ms | 85% |
| 900ms | 95% |
| 約1,200ms | 停止 |

5乗（easeOutQuint）も試しましたが、半分の時間で97%進み、残りが「わずかに這う」だけで
余韻に見えなかったため3乗にしています。

### 未確認項目

実機（iPhone Safari・Android Chrome）での今日の印と、移動の減速の体感。
とくにiOSの慣性スクロールと自前アニメーションがぶつからないか。

### 残課題

シーズン外（6月末〜7月）に開いたときの見え方。印もボタンも出ないだけですが、実際には未確認です。

### 人間が確認すべき点

減速の速さと長さ（`320ms + 距離 × 0.28`、上限1,300ms）。速すぎ・遅すぎがあれば数値だけで直せます。

## 2026-09-08 過密日程カレンダーを公開し、入口ページへ載せる

### 変更ファイル

- `public/calendar.html`、`public/assets/calendar.css`、`public/assets/calendar.js`（新規）
- `public/assets/thumbs/dense-calendar.webp`、`experiments/site-index/thumbs/dense-calendar.webp`（新規）
- `public/data/tools.json`（`dense-calendar` を予想スカッドの次に追加。現役4件・過去2件）
- `public/index.html`（noscript の一覧に1行追加）
- `tools/check-static-assets.mjs`（`calendar.css` / `topbar.css` の波括弧数と `calendar.html` の参照を検証）
- `docs/dense-schedule-calendar.md`、`docs/site-index.md`、`docs/project-structure.md`、
  `docs/roadmap.md`、`docs/production-inventory-audit.md`、
  `experiments/dense-schedule-calendar/README.md`

### 変更内容

`experiments/dense-schedule-calendar/` のプロトタイプを `public/` へ移しました。
`docs/dense-schedule-calendar.md` の「本番の置きどころ」で決めたとおり、
年間スケジュールの表示モードには足さず、別ページにしています。

プロトタイプからの差分は、外向けの体裁とデータの読み方だけです。

- データの読み先を `data/matches.json` の1本にした。プロトタイプは配信の根が
  GitHub Pagesと手元で違うため2つのURLを順に試していましたが、公開版では要りません。
- `title`・`description`・OGP・favicon をほかの公開ページと同じ形で入れた。
- 「使い方」の出典と免責を公開版の文面にし、年間スケジュールへのリンクを足した。
  検証用ページである旨の注意書きは外しています。
- トップバー・背景・「使い方」パネル・間隔の色分けの実装はプロトタイプのままです。

入口ページには `id: "dense-calendar"`、`accent: "#c8402e"`（中2日以下の赤）で、
**予想スカッドの次**に置きました。サムネイルは
`docs/ui-prototype-workflow.md` の手順どおり、430×880・画素密度2倍・`Asia/Tokyo` で
10〜11月（赤と橙が続くところ）を撮り、ブラウザの `canvas.toDataURL("image/webp", 0.82)` で
344×704のWebPにしています。

`tools/check-static-assets.mjs` に新ページの参照チェックを足しました。
`tools.json` と noscript の突き合わせ、版数の突き合わせは既存の仕組みがそのまま効きます。

`--topbar-gap` は、別セッションが `squad.css` の宣言を消したことでリポジトリから
完全に消えました。`topbar.css` 側の記述は固定をやめた時点（#256）で既に落ちています。
`docs/site-index.md` に残っていた「予想スカッド側でやること」を、完了した内容へ書き換えました。

### 確認結果

`npm run check` 全項目成功。内訳のうち今回に関係するものは次のとおりです。

- `ツール一覧の検証に成功しました。現役4件、過去のページ2件です。`
- `noscriptOK public/index.html: tools.json の live 4件と一致`
- `波括弧OK public/assets/calendar.css`、`波括弧OK public/assets/topbar.css`
- `参照OK public/calendar.html: assets/calendar.css, assets/topbar.css, assets/calendar.js, assets/index-nebula.js`
- `版数OK`

Chromium（幅320px・390px）で `calendar.html` を確認しました。

- 11か月・71ボックス（確定40＋候補31）を描き、候補日のHOMEバッジ15個が見える
- ネビュラが動く（`body.has-nebula`）、トップバーが上端、横スクロールなし
- コンソールエラーなし、読み込み失敗なし

入口ページでは、カードが年間スケジュール・予想スカッドの次に並び、サムネイルが表示され、
`calendar.html` へリンクすることを確認しました。

### 未確認項目

実機（iPhone Safari・Android Chrome）での公開版。プロトタイプでは確認済みですが、
公開版のURLでは未確認です。

### 残課題

- 幅320pxで12文字の対戦相手名2件が省略記号になる（大会名バッジを右端に固定する仕様のため）。
- DOM契約の検証（`validate-app-contract.js` 相当）は用意していません。
  このページが個人状態を持つようになったら検討します。
- SUPPORTER TIMELINE 側に残る `--topbar-h` の記述。動きとしては0に戻っているだけです。

### 人間が確認すべき点

入口ページでの並び順（予想スカッドの次）とサムネイルの見え方。
公開版の実機表示。

## 2026-09-08 トップバーの固定をやめ、カレンダーの画面をカレンダーに譲る

### 変更ファイル

- `public/assets/topbar.css`（固定をやめ、リンクを1本に）
- `public/sanga202627season.html`、`public/squad.html`、`public/timeline.html`、
  `public/sanga2025season.html`、`public/sanga_slides.html`、`public/TradePost/index-v1.html`
  （バーのマークアップ差し替え。年間スケジュールは `<body class="topbar-row">` も付ける）
- `experiments/dense-schedule-calendar/`（題を1行に、操作バー、「見かた」パネル）
- `docs/site-index.md`、`docs/project-structure.md`、`docs/dense-schedule-calendar.md`、
  `docs/roadmap.md`、`docs/ai/BROWSER_CHECKLIST.md`

**`public/assets/squad.css`、`public/assets/timeline.css`、`public/assets/timeline.js` は
今回いっさい触っていません。** 別セッションが予想スカッドとSUPPORTER TIMELINEを編集中のためです。
`squad.html` と `timeline.html` はバーのマークアップとキャッシュ用の版数で衝突する可能性があります。
`docs/parallel-work-policy.md` に従い、先にマージされたほうへ寄せて
`npm run fix:asset-versions` を掛け直してください。

### 変更内容

利用者の実機確認で、画像生成画面でバーが消えること、生成画像に写り込まないこと、
SUPPORTER TIMELINEの下部メニューと重ならないことを確認できました。そのうえでの指摘に対応しています。

1. **トップバーを画面に固定しない。** 「邪魔になる場面が出てきそう」という判断で、
   通常のフローに戻しました。固定をやめたことで、高さぶんの `body` の `padding-top`、
   その計算に使っていた `--topbar-h` の宣言、ダイアログと重ね順を取り合わないための指定が
   まとめて不要になりました。
2. **リンクを `SANGA TOOLBOX` 1本にし、アイコンは入口ページと同じくXへ向けた。**
3. **カレンダーの説明・凡例・注記を「見かた」パネル（`<dialog>`）へ移した。**
   月ジャンプは枠で囲った操作バーに収め、その中に「見かた」ボタンを並べています。

`--topbar-h` を宣言しなくなったことで、`timeline.css` の `top: var(--topbar-h, 0px)` と
`timeline.js` の監視位置は0に戻り、貼り付き見出しは元どおり画面上端で止まります。
`squad.css` の `--topbar-gap: 16px` は参照されなくなりました。どちらも上記の理由で残しています。

固定をやめたぶん、帯を画面幅いっぱいに見せる指定が要りました。

- `margin-inline: calc(50% - 50vw)`: `body` に左右の余白があるページ（予想スカッド、スライド）
- `align-self: stretch`: 縦並びflexで中央寄せの `body`（予想スカッド、2025シーズン日程）。
  無いと帯が中身の幅（実測220px）に縮む
- `body.topbar-row` の折り返し: 横並びflexの `body`（年間スケジュールだけ）。
  無いと帯が本文の隣に並び、実測で幅220px・高さ2850pxの縦帯になる

### 確認結果

`npm run check` 全項目成功。`npm run fix:asset-versions` で版数を更新済み。
`docs/dom-inventory.md` は差分なし。

Chromium（幅320px・390px・430px・768px・1280px）で確認しました。

- 公開6ページすべてでバーが `position: static`、高さ65px、幅が画面いっぱい。
  600pxスクロールすると画面外へ流れる（`top` が負になる）
- アイコンが `https://x.com/kou_osakacity`、`SANGA TOOLBOX` が `index.html`
  （`TradePost` は `../index.html`）
- 横スクロールが出ない（`TradePost` の1pxは変更前からある既存のもの）
- `--topbar-h` は未宣言。SUPPORTER TIMELINEの貼り付き見出しが `top: 0` に戻る
- プロトタイプ: 画面上部の飾りが313px→155px。「見かた」がEscで閉じ、
  背面のスクロール止めが戻る

あわせて同日中に、次の3件を追加で直しています。

- **スライドのバーが20px下がって始まっていたのを直した。** `sanga_slides.html` の
  `body { margin: 20px }` を `margin: 0; padding: 0 20px 20px` にし、`table` に
  `margin-top: 10px` を足して `caption` の10pxと合わせました。見た目の余白は変わりません。
  更新の終わったページで担当が重ならないため、こちらのPRで直しています。
- **「見かた」を「使い方」に統一した。** 年間スケジュールのパネルと同じ言い方に揃えました。
- **「使い方」ボタンを月ジャンプの囲みの外、一番左へ出した。** 囲みに入れるのは月ジャンプだけにします。

予想スカッドにも同じ16pxのずれが残っていますが、`squad.css` は別セッションが編集中のため
触っていません。直し方は `docs/site-index.md` の
「予想スカッドだけ、バーが16px下がって始まる」に書いてあります。

### 未確認項目

実機（iPhone Safari・Android Chrome）でのバーの見え方と「使い方」パネル。
`margin-inline: calc(50% - 50vw)` は、クラシックなスクロールバーを出すデスクトップブラウザで
スクロールバーの幅ぶん横に溢れる可能性があります。スマートフォン最優先のためそのままにしています。

### 残課題

- 予想スカッド側の2点（`--topbar-gap` の削除と、バーを画面上端から始める上余白の移し替え）。
  手順は `docs/site-index.md` の「予想スカッドだけ、バーが16px下がって始まる」。
- `timeline.css` / `timeline.js` の `--topbar-h` まわりを外す（動きとしては既に0へ戻っている）。
- 過密日程カレンダーの本番移植（別ページ）。

### 人間が確認すべき点

トップバーの位置。予想スカッドだけ、ページ自身の上余白ぶん（16px）バーが下がって始まります。
ほかの5ページは画面上端です。

## 2026-09-08 公開ページ共通トップバーと、過密日程カレンダーの実機指摘対応

### 変更ファイル

- `public/assets/topbar.css`（新規。共通トップバー）
- `public/sanga202627season.html`、`public/squad.html`、`public/timeline.html`、
  `public/sanga2025season.html`、`public/sanga_slides.html`、`public/TradePost/index-v1.html`
  （トップバーの読み込みとマークアップを追加）
- `public/assets/squad.css`（`--topbar-gap: 16px` の宣言だけ）
- `experiments/dense-schedule-calendar/`（HOMEバッジの修正、ネビュラの地、トップバー、文言）
- `docs/site-index.md`、`docs/project-structure.md`、`docs/dense-schedule-calendar.md`、
  `docs/roadmap.md`、`docs/ai/BROWSER_CHECKLIST.md`

`public/index.html` と `assets/index.css` は変更していません。入口ページのバーは自前のままです。

### 変更内容

利用者の実機確認（iPhone Safari）で、月見出しの貼り付き、ミニマップの操作、色の読み取り、
斜線の量はいずれも問題なしと確認できました。そのうえで出た指摘4件に対応しています。

1. **候補日のHOMEバッジが見えない。** プロトタイプのCSSの不具合でした。
   `.is-candidate .ha-h` が同じルールで `background:currentColor` と `color:var(--paper)` を
   指定していたため、`currentColor` が `--paper` に解決されて白地に白文字になっていました。
   大会色を `--comp` というカスタムプロパティに逃がして直しています。
   該当は候補日だけを持つHOMEの8試合（sec21/23/24/26/28/32/35/37）。
   `matches.json` 側でHOME/AWAYが空なのは、勝ち上がり前提で対戦相手も会場も未定の
   カップ戦8件（天皇杯6・ルヴァン2）だけで、こちらはデータどおりです。日程データは変更していません。
2. **地を入口ページと同じネビュラにする。** `index-nebula.js` を進行的強化として読み、
   WebGLが使えなければCSSのぼかしが残るようにしました（SUPPORTER TIMELINEと同じ作り）。
3. **文言の作り直し。** 説明を1文に縮め、11項目あった凡例を `間隔` `大会` `未確定` の3群に分けました。
4. **全ページへ共通トップバー。** `public/assets/topbar.css` を新設し、入口ページ以外の
   公開6ページへ置きました。

トップバーの実装で判断したことは3つです。

- **`position: fixed` にした。** 公開ページの `body` は「横並びflexで中央寄せ」（年間スケジュール）、
  「縦並びflexで中央寄せ」（予想スカッド・2025シーズン日程）、「`margin: 20px`」（スライド）と
  まちまちで、`sticky` では幅と位置が揃いませんでした。
- **高さぶんは `body` の `padding-top` で空けた。** 空の要素を1つ置く方法を先に試しましたが、
  年間スケジュールの `body` が横並びflexのため、その要素が本文の隣に並んでページを右へ169px
  押し出しました。ページ側が上余白を持つ場合は `--topbar-gap` で足します（現在は `squad.css` の16pxだけ）。
- **地を不透明にした。** 入口ページのバーは下端を透明にして背景を透かしますが、共通バーの下には
  白い紙の面や白い表が流れるため、白い文字が読めなくなります。

### 確認結果

`npm run check` が全項目成功。`npm run fix:asset-versions` で版数を更新済み。
`docs/dom-inventory.md` は差分なし（生成対象がJavaScriptだけで、トップバーはJavaScriptを持たないため）。

Chromium（幅390px、一部320px）で公開6ページ＋入口ページを確認しました。

- 6ページすべてでバーが上端に貼り付き、高さ65px、幅いっぱい、アイコンが表示され、
  リンクが `index.html`（`TradePost` は `../index.html`）へ向くこと。
- 横スクロールが発生しないこと（`TradePost` の1pxは変更前からある既存のもの）。
- 入口ページのバーは変わっていないこと（高さ64px、アイコンはXへ）。
- プロトタイプで候補日のHOMEバッジが見えること（`background: rgb(123,0,100)` / `color: rgb(251,250,252)`）。

バーを置いたあとに見つけて直したものが2つあります。

- **ダイアログがバーに覆われる。** バーの `z-index` は100で、年間スケジュールの暗幕（20）と
  パネル（21）より前に出ていました。重ね順を入れ替えると通常表示でカードがバーの上に乗るページが
  出るため、開いている間だけ隠す形にしています（画像生成画面・設定・使い方・スカッドの選手ピッカー）。
- **SUPPORTER TIMELINEの見出しがバーの裏に入る。** 自前の貼り付き見出しが `top: 0` だったため、
  バーの下に潜っていました。`top: var(--topbar-h, 0px)` にし、帯へ縮む判定
  （IntersectionObserver）の上端も同じだけ下げています。下げないと、貼り付いてから縮むまでが
  バーの高さぶん遅れます。

### 未確認項目

実機（iPhone Safari・Android Chrome）でのトップバー。特に次の3つ。

- 年間スケジュールの画像生成画面・設定・使い方でバーが隠れること（`:has()` を使っている）。
- 予想スカッドのPNG生成にバーが写り込まないこと。
- SUPPORTER TIMELINEの貼り付き見出しと下部メニューがバーと重ならないこと。

### 残課題

過密日程カレンダーの本番移植（別ページ）。手順は `docs/dense-schedule-calendar.md` の
「本番移植前にやること」に6項目。

### 人間が確認すべき点

トップバーを6ページすべてに置いてよいか（アーカイブ扱いの2025シーズン日程・スライドを含む）。
`TOOLS` / `ABOUT` の2項目でよいか。入口ページのバーと違い、地を不透明にした判断。

## 2026-09-08 過密日程カレンダーの設計とプロトタイプ

### 変更ファイル

- `docs/dense-schedule-calendar.md`（新規）
- `experiments/dense-schedule-calendar/`（新規。README・prototype.html/css/js）
- `AGENTS.md`（変更対象別の引き先に1行追加）
- `docs/roadmap.md`（進行中・確認中に1行追加）
- `docs/source-and-license.md`（祝日データの出典を追加）

`public/` は変更していません。

### 変更内容

試合と試合の間隔（中n日）で全日を色分けする縦1本のカレンダーを、`experiments/` に作りました。
`public/data/matches.json` の正本をそのまま読み、2026年8月1日〜2027年6月30日の334日を描きます。

設計上の判断は次の4点です。

1. **本番の置きどころは別ページを推奨**。年間スケジュールの表示モードへ足す案と比較し、
   表示列・絞り込み・色枠状態・共有画像生成をまとめて無効化する必要があるため見送りました。
   比較表は `docs/dense-schedule-calendar.md` の「本番の置きどころ」にあります。決定は未了です。
2. **間隔は「試合が無い日の連続」の長さで数える**。指示の
   `中n日 = 次の試合日 − 前の試合日 − 1` と同じ値になり、描いた試合日と必ず一致します。
3. **未確定日程は候補日すべてに点線の箱を置き、前後の区間に斜線を掛ける**。候補日も
   間隔の計算に入れるため、結果としていちばん詰まった読み方になります。
4. **色は既存サイトの系統へ寄せ、コントラスト比で濃さを決めた**。指示のACL色 `#0E8E86` は
   白文字で4.0:1と不足するため `#116b66` にしています。根拠は設計文書の配色表にあります。

### 確認結果

`npm run check` が全項目成功（`public/` 未変更のため既存検証への影響なし）。

Chromium（幅320px・390px・430px）で次を確認しました。

- 334日・71ボックス（確定40＋候補31）を描き、横スクロールが出ないこと。
- 月見出しが画面上端に貼り付き、次の月で入れ替わること。
- ミニマップの表示範囲枠がスクロールに追従し、タップとドラッグで移動できること。
- 幅320pxで省略記号になる対戦相手名は12文字の2件だけであること。

### 未確認項目

実機（iPhone Safari・Android Chrome）での貼り付き見出しとミニマップのドラッグ。
GitHub Pagesでの表示（`main` へマージするか `workflow_dispatch` の実行が必要）。

### 依頼者の判断（2026-09-08）

- **中断期間の色**: 6段目として `中14日以上` を中立（グレー）にする。中6日と同じ緑では
  「安全」の意味が薄れるため。中n日の文字が付くのでシーズン前後の中立とは読み分けられる。
- **斜線の量**: 薄く細かくする。白ではなく薄い墨（`rgba(28,25,34,.12)`、2px幅・6px間隔）に
  したのは、中立の帯の上で白が見えなくなり、中2日以下の赤の上では白文字のコントラストを
  下げるため。区間を絞る案と、確定分だけを描く切り替えを置く案は採らない。
- **本番の置きどころ**: 別ページとして追加する。年間スケジュールの表示モードには足さない。
  表示列・絞り込み・色枠状態・共有画像生成をそのモードでだけ無効化する条件分岐が必要になり、
  既存のDOM契約とLocalStorageに対するリスクが、ページを増やさない利点を上回るため。

### 残課題

本番移植は別PRです。手順は `docs/dense-schedule-calendar.md` の「本番移植前にやること」に6項目。
移植前にiPhone SafariとAndroid Chromeでの実機確認が必要です。
その他の保留は同文書の「未確定・保留事項」に5件。

### 人間が確認すべき点

GitHub Pagesと実機でのプロトタイプ確認。
祝日データの利用条件（内閣府サイトの利用条件ページの所在を確認できていない）。

## 2026-08-28 SUPPORTER TIMELINE の企画設計とPhase 1プロトタイプ

### 変更ファイル

- `docs/supporter-timeline-design.md`（新規）
- `docs/news-extraction-research.md`（新規）
- `docs/fan-tools-research.md`（新規）
- `docs/concept/`（新規。元資料HTML2件と構成図）
- `experiments/supporter-timeline/`（新規。Phase 1プロトタイプ）
- `docs/service-scope.md`、`docs/roadmap.md`、`docs/personalization.md`、`docs/project-structure.md`、`AGENTS.md`

### 変更内容

公式情報をサポーター本人の時間軸に統合する非公式ツールの企画設計と、Phase 1の検証用プロトタイプを追加しました。
`docs/service-scope.md` の「ニュース連動カレンダー」構想の後継にあたります。

### 将来の保守に必要な設計判断

**AIによる日時抽出を使わない。** 当初はニュース記事をLLMで解析する設計でしたが、誤抽出を人間が確認する
運用負荷が現実的でないと判断しました。調査の結果、公式記事には `応募期限` `販売開始日時` などの意味ラベルがあり、
**意味ラベルの直下だけを allow-list で解析すれば決定的なパーサで足りる**ことが分かりました。
そのうえで、確実に読めない記事は**日時を抽出せずURLだけ残します**（画像のみ、変更履歴あり、複数イベント、
ラベルなし、日付継承が必要の5条件）。「誤りを人間が直す」のではなく「取れないものは取らない」設計です。

**確定していない日時をICSに出さない。** `matches.json` は57試合中28試合が未確定、18試合が候補日複数です。
`date_precision`（`datetime` / `date` / `candidates` / `unknown`）で画面表示とICS出力を別々に分岐させ、
候補日と日程未定は画面には出してもカレンダーには流しません。購読カレンダーに入った予定は確定情報として
届くためです。

**変更検知はメールを起点にする。** 記事側は日時変更が既存記事の上書きとして反映され、変更前の値が
取り消し線で残ります。素朴に拾うと古い日時を掴むため対象外条件に入れました。代わりに公式メールでは
変更が独立した1通として届くため、そちらを起点にします。

**プロフィールは端末から出さない。** イベント側は `audience`（誰向けかという事実）だけを公開データに持ち、
利用者の属性はLocalStorageに置いて照合も端末内で行います。静的ファイルの配信だけでパーソナライズが成立します。

**シーズンパスは会員種別と独立した軸。** SANGA CREW の等級（`platinum` / `gold` / `regular` / `kids`）と
シーズンパス保有は別で、「ゴールドクルーでシーズンパス保持者」が成立します。`has_season_ticket` を
別キーで持ちます。1試合のチケット販売は5段階に分かれ、同じ試合に販売開始が5件並びます。

**収益化しない。** 公式サイトの利用規約が営利目的の行為を禁止しているため、アフィリエイトは採用しません。
ホテル提案（`tools/hotels/`、中断中）にも同じ判断が及びます。

**出典は記事URLへ直接リンクする。** 規約はトップページへのリンクを求めていますが、記述は「お願い」であり、
日時という誤ると実害が出る情報を扱う以上、利用者がその場で一次情報を確認できることを優先しました。

### 確認結果

ヘッドレスChromium（幅430px、`Asia/Tokyo`）:

- 「次にやること」が直近のACTION 1件を出し、過ぎた段階を飛ばす
- MY予定が公式イベントと同じ日の時系列に混ざる（17:00配布 → 18:10座席へ移動 → 19:00キックオフ）
- チケット絞り込みで販売5段階が並ぶ
- ICS書き出しで日時が確定していないものを除外。時刻はUTC変換、時刻未定は `DTSTART;VALUE=DATE`
- 横スクロールなし、JavaScriptエラーなし

実機:

- **Android** — `.ics` のダウンロードとカレンダーアプリへの受け渡しに成功
- **iOS Safari** — 成功。取り込み前に件数と全件リストのプレビューが出る。`DTEND` も反映される

### 未確認項目

- ニュース記事の実件数（調査で月40件と月96件の開きがある。ニュース一覧の最終ページで確定する）
- 公式サイトのJSON-LDの有無、`sitemap.xml` の内容、CORS
- 公式サイトからの取得可否そのもの（取得できるまでは手入力運用）
- メールのHTML本文に日時があったのか、画像主体で本文が薄いのか

### 残課題

- Phase 2（プロフィール照合）が次の一手の第一候補。詳細は `docs/supporter-timeline-design.md` の「現在地と次の一手」
- ICSは1回きりの取り込みで、日時変更に追随するには購読フィード（`webcal:`）が要る
- MY予定がICSに含まれる。iOSは取り込み前に外せるがAndroidにはその画面がない
- 同時刻イベントの並び順はカレンダーアプリ側に依存し制御できない
- 過去のイベントがタイムラインに残り続ける

### 人間が確認すべき点

- ニュース一覧の最終ページを見て、月あたりの記事数を確定する
- チケット販売スケジュールの常設ページで、先行販売5段階の順序を確認する
- プロトタイプを継続して触り、実データが入る前に表示の過不足を判断する

## 2026-08-25 検証コマンドの集約とアーカイブ検索除外

### 変更ファイル

`package.json`（新規）、`tools/check-static-assets.mjs`（新規）、`docs/ai/EFFICIENCY-BACKLOG.md`（新規）、
`AGENTS.md`、`README.md`、`docs/project-structure.md`、`docs/codex-workflow.md`、`docs/ai/PLAN.md`、
`.gitignore`、`.github/workflows/static-checks.yml`、`.github/workflows/squad-checks.yml`、
`.github/workflows/deploy-production.yml`

### 変更内容

検証コマンドを `package.json` の `npm run check` 系へ集約し、文書とワークフローYAMLの双方から
同じスクリプトを呼ぶようにした。CIのステップ内にPythonで直書きしていたCSS波括弧数チェックと
HTML参照チェックは `tools/check-static-assets.mjs` へ移し、手元でも同一の検証を実行できるようにした。
あわせて `AGENTS.md` に `docs/archive/` を調査時の検索対象から外す旨を明記した。

公開物（`public/` 配下）の変更はない。検証の内容と対象は移設前と同じで、squad.cssの波括弧数と
squad.htmlの参照チェックのみ新規に追加している。

### 確認結果

`npm run check` が全項目成功。matches 57件、players 39件、フォーメーション17件、スタイル8件を確認。
`npm run check:squad:browser`（Playwright）はこの環境では未実行。

### 未確認項目

GitHub Actions上での実行結果。3ワークフローすべてでステップを差し替えているため、PR上のCI結果で確認が必要。

### 残課題

`docs/ai/EFFICIENCY-BACKLOG.md` の課題3〜6（チェックリストのスクリプト移管、インベントリ文書の自動生成化、
必読表の索引方式化、1PR=1ブランチの明文化）。

### 人間が確認すべき点

`--expected-count 57` の定義箇所が `package.json` へ移った点。日程件数を変える際はここを更新する。

## 2026-08-25 文書構成の整理（インベントリ自動生成・索引方式・チェックリスト圧縮）

### 変更ファイル

`tools/generate-dom-inventory.mjs`（新規）、`docs/dom-inventory.md`（新規・自動生成）、
`tools/validate-app-contract.js`、`package.json`、`AGENTS.md`、`docs/project-structure.md`、
`docs/ai/JS_CHANGE_CHECKLIST.md`、`docs/parallel-work-policy.md`、`docs/roadmap.md`、
`docs/ai/EFFICIENCY-BACKLOG.md`、索引を追加した7文書（`data-schema` / `filtering` / `squad-builder` /
`display-modes` / `operation-flow` / `deploy-policy` / `personalization`）、
`docs/archive/implementation/` へ移動した3文書（`js-inventory` / `css-inventory` / `html-analysis`）

### 変更内容

`docs/ai/EFFICIENCY-BACKLOG.md` の課題3〜6を実施した。

DOM識別子の一覧を手書きから自動生成へ変えた。`tools/generate-dom-inventory.mjs` が
`app.js` と `squad-builder.js` からid・class・data属性・aria属性・LocalStorageキーを抽出し、
`npm run check:static` が `--check` で実装との差分を検出する。

`JS_CHANGE_CHECKLIST.md` は199行から121行へ縮小した。`validate-app-contract.js` が既に
検証している項目を文書から削り、自動化されていなかった `PANEL_CLOSE_DELAY_MS=240` は
契約チェックへ追加した。残したのは実ブラウザ確認と人間の判断が必要な項目だけ。

`AGENTS.md` の「作業前の必読文書」を「文書の引き方」へ変更し、主要7文書の冒頭へ索引表を置いた。
整理作業前の棚卸し3本は履歴として `docs/archive/implementation/` へ移した。

公開物（`public/` 配下）の変更はない。

### 確認結果

`npm run check` が全項目成功。`generate-dom-inventory.mjs --check` の差分検出は、
生成結果を意図的に書き換えて失敗することを確認済み。

### 未確認項目

GitHub Actions上での実行結果。`check:static` に生成物の差分検出を追加したため、PR上のCIで確認が必要。
実ブラウザでの表示・操作（今回はJavaScriptの挙動を変更していないため影響しない想定）。

### 残課題

なし。新しい効率改善の課題は `docs/ai/EFFICIENCY-BACKLOG.md` の「今後の課題」へ追記する。

### 人間が確認すべき点

棚卸し3本をアーカイブへ移した判断。現行情報として必要なものは `docs/dom-inventory.md` と
`docs/personalization.md` が持っているが、当時の調査内容を現行文書として残したい場合は差し戻す。

