# スプレッドシート更新から本番反映までの運用手順

## 索引

日程データ更新の標準手順です。番号順に実施します。

> [!IMPORTANT]
> **正本は `public/data/matches.json`（57件。うち `is_visible: false` の7件は画面に出さない）です。**
> `docs/sheets/schedule.initial.csv` は2026年6月22日時点の49件スナップショットで、現在値ではありません。
> このCSVから `public/data/matches.json` を作り直すと、6月以降の変更と8件の行が消えます。
> 2026-12-14 に、1〜5の手順をこの前提に合わせて書き直しました。

| 知りたいこと | 節 |
| --- | --- |
| 手順の全体像 | 全体の流れ |
| 直し方（JSONを直す／スプレッドシートを使う） | 2. 直し方を選ぶ |
| スプレッドシートでまとめて直す | 3. スプレッドシートで直す |
| 生成物を作り直す | 4. 生成物を作り直す |
| 生成結果を検証する | 5. 生成JSONを検証する |
| 本番へ反映する | 8. スターレンタルサーバーへ本番デプロイする |
| うまくいかないとき | 10. トラブル時の確認ポイント |
| 更新種別ごとの注意 | 11. 更新種別ごとの注意点 |

## この手順の目的

この手順は、京都サンガF.C.年間スケジュールページの日程更新、キックオフ時刻追加、会場確定、チケットURL追加、放送配信情報追加、戦績更新などを、安全に本番反映するための標準手順です。

公式の発表を確かめて `public/data/matches.json` を直したあと、生成物の作り直し、検証、PR作成、GitHub Pages確認、スターレンタルサーバーへの本番デプロイ、本番URL確認までを毎回同じ流れで実施します。

日程データだけを直したPRや小さいコード変更は、CI と安全柵が通れば自動でマージされ、本番へも自動で反映されます（2026-12-19 から。`docs/deploy-policy.md` の「自動マージの安全柵」「自動の本番反映」）。日程データの行が大きく減るなど安全柵に当たるときは、Kou の承認で止まります。

## 全体の流れ

```text
公式の発表を確かめる
→ public/data/matches.json を直す
   （まとめて直すときだけ: matches.json → tmp/ のCSV → スプレッドシート → tmp/ のCSV → tmp/ のJSON → 変えた行だけ matches.json へ）
→ 生成物を作り直す（ガイド・タイムライン・購読フィード・版数・sitemap）
→ docs/schedule-audit.md に記録
→ npm run check
→ PR作成
→ CI と安全柵が通れば自動マージ
→ スターレンタルサーバーへ自動で反映（反映後に本番と main を sha256 で照合）
→ GitHub Pages・本番URL確認
```

標準的な作業順は次のとおりです。

1. 公式の発表（京都サンガF.C.公式サイト、Jリーグ公式など）を確かめます。
2. `public/data/matches.json` を直します。数試合ならJSONを直接、まとめて直すならスプレッドシートを使います（2・3）。
3. 生成物を作り直します（4）。
4. `docs/schedule-audit.md` の記録欄に、変えた試合・項目・出典を残します。
5. `npm run check` を通します（5）。
6. 差分を確認してPRを作成します。
7. CI と安全柵が通ると自動でマージされます。マージ後、GitHub Pagesで表示を確認します。
8. スターレンタルサーバーへは GitHub Actions が自動で反映します（失敗すると Issue で知らせが届きます）。
9. 本番URLで表示とキャッシュ状態を確認します。

## 1. 直すときのルール

JSONを直すときも、スプレッドシートで直すときも同じです。列（項目）の定義は `docs/data-schema.md`、
スプレッドシートの列は `docs/sheets/schedule-columns.md` と `docs/sheets/schedule-template.md` を参照してください。

* 既存の `id`（`sec01`〜`sec49`、`acl-md1`〜`acl-md8`）を変えません。LocalStorageの保存状態と紐づきます。
* 行を消しません。取りやめた試合は `is_visible: false` にします（11の「勝ち上がり枠が無くなったとき」）。
* 配列は日付順に並べます（日付が決まって順番が変わったら、配列の位置も動かします）。
* 開催日と候補日は同時入力しません。
* 開催日は `YYYY-MM-DD` 形式にします。
* 候補日は複数ある場合 `|` 区切りにします。
* 状態は `確定` / `未確定` のどちらかにします。
* 試合状態は `試合前` / `試合中` / `試合終了` / `延期` / `中止` / `未定` のいずれかにします。
* 表示フラグは `表示` / `非表示` のどちらかにします。
* `メモ` は運用者向け非公開メモであり、公開JSONには出しません。
* 個人メモ、参戦予定、視聴予定、気になる試合などはLocalStorage側で扱うため、スプレッドシートには入れません。
* チケット販売開始日時やイベント申込締切などは、年間スケジュールページの試合シートには詰め込まず、将来のニュース連動カレンダー側または別データで扱います。

## 2. 直し方を選ぶ

**数試合の変更は `public/data/matches.json` を直接直します。** 2026年12月の更新（#472 の天皇杯敗退、#474 のルヴァン杯の行の復元、
#482 の後半戦日程）はすべてこの形です。変えた行の `source_url` と `source_checked_at` も更新します。

**多くの試合をまとめて見直すときだけ、スプレッドシートを使います（3）。**

どちらの場合も、`docs/sheets/schedule.initial.csv` から `public/data/matches.json` を作り直しません。

## 3. スプレッドシートで直す

スプレッドシートには、**いまの `public/data/matches.json` から作ったCSV**を取り込みます。
古いスプレッドシートや `docs/sheets/schedule.initial.csv` を使い回しません（6月時点の内容に戻ります）。

```bash
# いまのJSONからスプレッドシート用のCSVを作る（tmp/ はコミットしない）
node tools/export-matches-to-sheet-csv.js public/data/matches.json tmp/schedule-from-current-json.csv
```

1. `tmp/schedule-from-current-json.csv` をスプレッドシートの `試合` シートに取り込みます（手順は `docs/sheets/schedule-template.md` の8）。
2. `試合` シートを直します。
3. `試合` シートを開いた状態で「ファイル」→「ダウンロード」→「カンマ区切り形式（.csv）」を選び、`tmp/` に保存します。
   **開いているシートだけがCSVになります。** フィルタで隠れた行が無いか、ヘッダー行と57件の試合行があるかを確かめます。
4. CSVからJSONを `tmp/` に作り、検証します。

```bash
node tools/generate-matches-from-csv.js tmp/schedule.csv tmp/matches.generated.json
node tools/validate-generated-matches.js tmp/matches.generated.json --expected-count 57 --strict
```

5. `tmp/matches.generated.json` といまの `public/data/matches.json` を見比べ、**変えた試合の行だけ**を `public/data/matches.json` に移します。
   生成すると、全試合の `updated_at` が実行時刻に、`meta.source` がCSVのパスに変わります（2026-12-14 に、いまのJSONから
   CSVを作って戻すと、違いはこの2つだけになることを確かめた）。ファイルごと置き換えると、意味のない差分が57行に乗ります。

`メモ` 列は運用者向けの非公開メモで、公開JSONには出ません。`docs/sheets/schedule.initial.csv` は
書き換えません（スナップショットとして残す）。

## 4. 生成物を作り直す

`public/data/matches.json` から作る生成物があります。直したら、まとめて作り直します。

```bash
npm run generate:away       # アウェイ遠征ガイド（public/data/away-guide.json）
npm run generate:timeline   # タイムライン・購読フィード・版数（?v=）・sitemap
```

`npm run generate:timeline` は `experiments/supporter-timeline/calendar-events.sample.json` も作り直します
（`public/data/matches.json` から作る生成物なので一緒に変わります）。版数（`?v=`）は手で上げません（12の「キャッシュ対策」）。

## 5. 検証する

```bash
npm run check
```

`check:data` の中で `tools/validate-matches.js` と `tools/validate-generated-matches.js --expected-count 57 --strict` が動きます。
生成物を作り直し忘れると、`--check` の付いた検査（ガイド、タイムライン、購読フィード、版数、sitemap）が落ちます。

検証のほかに、次の点も目で確かめます。

* `id` が変わっていないこと、行が消えていないこと。
* 開催日（`match_date`）と候補日（`date_candidates`）が同時に入っていないこと。
* 未定・候補日の試合が `status: tentative` のままであること。
* `メモ` 列の内容が公開JSONに出ていないこと。

## 6. GitHubへPRを作成する

検証に成功したら、差分を確認してGitHubへPRを作成します。

PR作成前に確認することは次のとおりです。

* `public/data/matches.json` の差分が、変えた試合の行だけであること（スプレッドシートを使ったときは `updated_at` が全行で動いていないこと）。
* `docs/sheets/schedule.initial.csv` に差分がないこと。
* `docs/schedule-audit.md` に変更の記録があること。
* HTML/CSS/JavaScriptを変更していない場合は、それらのファイルに差分がないこと。
* GitHub Actionsワークフローや認証情報関連ファイルに不要な差分がないこと。
* `.env`、秘密鍵、サービスアカウントJSON、APIキー、Secretsの実値が含まれていないこと。
* `tmp/` 配下の生成物をコミットしていないこと。

PR本文には、更新内容、検証コマンド、GitHub Pagesで確認する予定の項目、本番デプロイは別途手動で行うことを記載します。

## 7. GitHub Pagesで確認する

PRをマージして `main` ブランチへ反映すると、GitHub Pages確認環境のワークフローが動きます。Actionsの `GitHub Pages確認環境` が成功したあと、GitHub Pages上の公開ページを確認します。

確認項目は次のとおりです。

```text
□ ページが正常に読み込まれる
□ 50件表示される（57件のうち is_visible: false の7件は出ない）
□ 2026 / 2027 の見出しが出る
□ 日付が未定・候補日の試合が、未定・候補日として表示される
□ 注記（※）の番号と凡例が合っていて、表示が崩れていない
□ カードをタップして赤色枠・水色枠が切り替わる
□ リロード後も枠線状態が残る
□ 保存内容削除ボタンでLocalStorage状態を削除できる
□ 2列 / 3列 / 4列切替が動く
□ スマホ表示で崩れない
□ ページ下部のバージョン情報が更新されている
```

## 8. スターレンタルサーバーへ本番デプロイする

マージ後は GitHub Actions（本番サーバーデプロイ）が自動で反映します。手で流すのは明示的に実施するときだけで、手順は次のとおりです。

```text
GitHub
→ Sanga リポジトリ
→ Actions
→ 本番サーバーデプロイ
→ Run workflow
→ branch: main
```

手動デプロイ時の注意点は次のとおりです。

* 手で流すのは明示的に実施する場合のみです（自動の反映は `docs/deploy-policy.md` の「自動の本番反映」）。
* ワークフローの `confirm` には、ワークフローで求められている確認文字列を入力します。
* デプロイ対象は `public/` 配下のみです。
* Secretsの実値はリポジトリやPR本文に書きません。
* デプロイ前に `main` ブランチへ反映済みであることを確認します。
* ワークフロー内で日程検証に加え、スカッドのJavaScript構文、選手JSON、静的契約、Chromiumレイアウトを自動検証します。
* いずれかの事前検証が失敗した場合は、FTPアップロードを開始しません。

## 9. 本番URLで確認する

本番URLで、GitHub Pages確認と同じ観点を再確認します。

```text
□ ページが正常に読み込まれる
□ 50件表示される（57件のうち is_visible: false の7件は出ない）
□ 2026 / 2027 の見出しが出る
□ 日付が未定・候補日の試合が、未定・候補日として表示される
□ 注記（※）の番号と凡例が合っていて、表示が崩れていない
□ カードをタップして赤色枠・水色枠が切り替わる
□ リロード後も枠線状態が残る
□ 保存内容削除ボタンでLocalStorage状態を削除できる
□ 2列 / 3列 / 4列切替が動く
□ スマホ表示で崩れない
□ ページ下部のバージョン情報が更新されている
```

追加で確認することは次のとおりです。

* スマホ実機で確認します。
* 古いCSSやJSONが残っている場合は、再読み込みまたはキャッシュ削除を試します。
* 一時確認としてURL末尾に `?s=check` のようなクエリを付けて確認してもよいです。

## 10. トラブル時の確認ポイント

### FTPの `server-dir should be a folder`

* `STAR_SERVER_REMOTE_DIR` はフォルダとして扱われるため、必要に応じて末尾 `/` を付けます。
* アカウントでログインしたディレクトリ直下に置く場合は、空欄またはワークフロー仕様に沿った値を使います。
* 既存ドキュメントに正しい設定があれば、それに合わせます。

### FTPの `530 Login incorrect`

次のSecretsまたは設定値を確認します。実値はリポジトリ、PR、Issue、ドキュメントに書きません。

* `STAR_SERVER_HOST`
* `STAR_SERVER_USER`
* `STAR_SERVER_PASSWORD`
* `STAR_SERVER_REMOTE_DIR`

### FTPの `Timeout (control socket)`

* 一時的な通信問題の可能性があります。
* 何も変更していない場合は再実行で成功することがあります。
* 連続して失敗する場合はFTP情報、サーバー状態、接続制限を確認します。

### アップロード成功なのに表示が変わらない

* `STAR_SERVER_REMOTE_DIR` が正しいか確認します。
* 意図しないディレクトリへアップロードしていないか確認します。
* 本番URLの設置場所とアップロード先が一致しているか確認します。
* ブラウザキャッシュを確認します。

### スマホだけ古い表示になる

* キャッシュの可能性が高いです。
* JSONクエリ、app.jsクエリ、ページ下部バージョンを確認します。
* ブラウザキャッシュ削除、再読み込み、クエリ付きURL確認を試します。

## 11. 更新種別ごとの注意点

### 日程更新

* 開催日と候補日を同時入力しません。
* 状態を `確定` / `未確定` で更新します。
* 根拠URLと確認日を更新します。

### 勝ち上がり枠が無くなったとき（敗退）

2026-12-10 の天皇杯（ラウンド16敗退で sec42〜sec44）から、この扱いにしています。

* 行を消さず、`public/data/matches.json` のその試合の `is_visible` を `false` にします（スプレッドシートでは `表示フラグ` を `非表示`）。年間スケジュール・過密日程カレンダー・タイムライン・予想スカッドの試合選択・ガイドから消え、購読フィード（`public/timeline.ics`）では墓標（`STATUS:CANCELLED`、版+1）になります。
* **行を消さない理由:** 購読フィードの墓標は、UID から試合を引いて「試合日+7日」の期限を決めます（`tools/build-ics-feed.js` の `tombstoneExpiry`）。行を消すと試合を引けず、墓標が期限なしで残り続けます。2026-10-06 に行を消したルヴァン杯の sec46〜sec49 の墓標がそうなっていたため、2026-12-10 に消す前の行（`git show e9a5466^:public/data/matches.json`）を戻して非表示にしました（件数は53→57）。試合を引けない墓標があると、`tools/build-ics-feed.js --check`（`npm run check:static`）が失敗します。
* `matches.json` の件数は変わりません（`--expected-count` は直さない）。
* `npm run generate:timeline` で calendar-events・購読フィード・版数を作り直します（`experiments/supporter-timeline/calendar-events.sample.json` も `public/data/matches.json` から作る生成物なので一緒に変わります）。
* `tools/validate-calendar-events.js` が、非表示の試合だけに結び付く予定が calendar-events に残っていないかを確かめます。

### キックオフ時刻追加

* `キックオフ時刻` は `HH:MM` 形式で入力します。
* 未定の場合は空欄にします。

### 会場確定

* `会場` を更新します。
* 必要に応じて `公開メモ` を更新します。

### チケットURL追加

* `チケットURL` に公式URLを入れます。
* チケット販売開始日時は試合シートには入れません。

### 放送配信追加

次の列を更新します。

* `放送配信`
* `放送配信URL`

### 戦績更新

次の列を更新します。

* `試合状態`
* `京都得点`
* `相手得点`
* `結果`

得点と結果が矛盾しないように確認します。試合終了後は、必要に応じて根拠URLと確認日も更新します。

## 12. やってはいけないこと

* 本番サーバーを直接編集しません。
* 本番デプロイをPR内や確認前に行いません。
* 認証情報、サービスアカウントJSON、APIキー、`.env`、Secretsの実値を作成・保存・記載しません。
* `tmp/` 配下の一時生成物をコミットしません。
* `id` を安易に変更しません。`id` はLocalStorageの保存状態と紐づきます。
* `メモ` 列を公開JSONへ出しません。
* 個人メモ、参戦予定、視聴予定、気になる試合をスプレッドシートに入れません。
* チケット販売開始日時やイベント申込締切を試合シートへ詰め込みません。
* CSSやJS自体を変更していない場合は、不要にCSS/JSのバージョンを変えません。
* HTML/CSS/JavaScriptの表示変更、Google Sheets API連携、ニュース抽出、カレンダー連携、SNS投稿機能、フィルタリング機能をこの手順更新と混ぜません。

### キャッシュ対策

公開JSONの読み込みクエリ（`?v=`）は、CSS・JavaScript・画像と同じく
`tools/asset-versions.mjs` が参照先の内容ハッシュから決めます。**手で上げません。**

JSONを更新したら `npm run fix:asset-versions` を実行します。データの内容が変わった
参照だけ版数が変わり、変えていない参照は変わりません。上げ忘れは
`npm run check:static` が「版数が内容と一致しません」として落とします。

対象は次のとおりです（いずれも自動で書き換わります）。

* `public/assets/app.js` の `data/matches.json?v=...`
* `public/assets/squad-builder.js` の `data/players.json?v=...`、`data/matches.json?v=...`
* `public/assets/index-page.js` の `data/tools.json?v=...`
* `public/assets/timeline.js` の `data/calendar-events.json?v=...`、`data/matches.json?v=...`、`data/benefit-tickets.json?v=...`

手で確認・更新するのは、ページ下部のバージョン表記だけです。

現在の例は次のとおりです。

```text
Version 2026.06.19-1 / Data updated: 2026-06-19
```

CSSやJS自体を変更していない場合は、不要にCSS/JSのバージョンを変えない方針です。ただし、JSON読み込みキャッシュを更新するために `app.js` を変更した場合は、HTML側の `app.js` クエリも合わせて更新します。
