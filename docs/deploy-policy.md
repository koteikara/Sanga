# 本番サーバー反映手順

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 本番反映の前に何を確認するか | 本番反映前の確認手順 |
| 何をアップロードし、何をしないか | 本番アップロード対象ファイル / アップロードしてはいけないもの |
| 自動マージで何が止まるか（`needs-kou-approval` / `kou-approved`） | 自動マージの安全柵 |
| マージ後に本番へどう出るか・反映後の確認 | 自動の本番反映 |
| Kou が GitHub で1回だけ行う設定 | Kou が1回だけ行う設定 |
| 実際の反映操作（手動実行を含む） | GitHub Actionsによるデプロイ |
| 反映後の確認 | 本番反映後の確認項目 |
| 問題が起きたとき | ロールバック方針 / デプロイ時トラブル対応メモ |
| サーバー側にだけあるファイル | サーバー上のリポジトリ外ファイル |
| 複数セッションで作業しているとき | 流す前に、他のセッションが動いていないか確かめる |
| 反映後にJavaScriptまで確かめる | 反映後にブラウザで確かめる |

全文を読む必要はありません。該当する節だけを引いてください。

この文書は、`public/` 配下の公開ファイルをスターレンタルサーバーへ反映する仕組み（自動マージの安全柵、自動の本番反映、手動実行）と、その前後の確認手順をまとめたものです。

## 前提方針

* 本番サーバーへの反映は、PR が CI と安全柵を通って `main` に自動マージされたあと、GitHub Actions が自動で行います（2026-12-19 の Kou の決定）。破壊的・機微な変更だけは安全柵が止め、Kou の承認を待ちます。エージェントが手で本番デプロイを起動するのは、明示的な作業指示がある場合だけです。
* 正常なときは何も知らせません。失敗したとき・安全柵で止まったときだけ、`automation-alert` ラベルの Issue で Kou に知らせます（GitHub の通知が届く。外部サービスへの通知はしない）。
* スターレンタルサーバーへアップロードする対象は、原則として `public/` 配下の公開用ファイルのみです。
* 契約はスターサーバーの**フリープラン**です（2026-12-01 の運営者の決定時点）。フリープランは3か月ごとに更新の手続きが要り、忘れたときの扱いは確かめていません（2026-12-01 時点の公式ページによる。調査の記録は `docs/archive/research/starserver-form.md`）。いまはサーバー側の処理（PHP やサーバーのメールフォーム）を使っていません。
* GitHub Pagesは本番反映前の簡易確認環境として利用します。
* FTP、SSH、サーバーパスワード、APIキー、トークンなどの認証情報は、リポジトリに作成・保存・変更しません。
* `.env`、秘密鍵、サービスアカウントJSONなどの機密ファイルは、リポジトリにも本番アップロード対象にも含めません。
* 本番反映前に、直前の本番ファイルを必ず退避します（Workflowが自動で行います）。
* Cloudflare Worker（`workers/`）はこの手順の対象外です。サイトの本番反映では上がりません。`sanga-quiz-events` は、main への push で `workers/quiz-events/` が変わったとき（PR のマージを含む）に `.github/workflows/deploy-quiz-events-worker.yml` が別に出します（2026-12-06 の決定。`docs/workers.md`）。そのため、`workers/quiz-events/` を変える PR のマージは Worker の本番デプロイになります。サイトの本番反映の指示は、Worker のデプロイの指示にはなりません。

## 自動マージの安全柵

2026-12-19 の Kou の決定と、2026-12-20 の見直し（デジタル庁「AI駆動開発実践ガイドブック DS-930」の線引きに合わせた）による仕組みです。
止めるのが `.github/workflows/auto-merge-guardrail.yml` と `tools/guardrail/` です。

* **自動でマージ・本番反映するのは、中身がデータだけの PR**（取り込みなど）と、規模の小さいコード変更です。データとは `public/data/**`・`docs/sheets/**`・`public/timeline*.ics` と、版数（`?v=`）だけが変わった JS・HTML です。
* **コード・文書の変更は規模で止めます。** データ以外の変更が 10 ファイルか 300 行（足した行と消した行の合計）を超えたら Kou のレビューです。`tools/guardrail/config.json` の `code_review.mode` を `always` にすると、小さいコード変更も止まり、データだけの PR に限って自動になります（2026-12-20 に Kou が「小さいものは自動」を選んだので `small`）。
* **削除・権限変更・外部送信・デプロイ設定・課金**は、規模にかかわらず Kou の承認です（下の表）。
* **合否は決まった手段だけで決めます。** 必須チェックは `静的検証`（`npm run check:static` の構文検査・データ検証・テスト）と `guardrail`（規則での判定）です。AI の評価だけで通すことはしません。AI のレビューは追加の目として回すもので、必須チェックには入れません（「AI のレビューの扱い」）。

### 流れ

1. PR が作られる・更新される → CI（Static Checks の「静的検証」「変更範囲を判定」「スカッド事前検証」）が動く。
2. 同時に安全柵（ジョブ `guardrail`）が変更を判定し、結果を commit status `guardrail` として先頭コミットに付ける。
3. 当たらなければ（データだけ、または小さいコード変更なら）、下書きを外して自動マージ（merge commit）を有効にする。実際のマージは、必須チェック（`静的検証` と `guardrail`）がそろって成功した時点で GitHub が行う。
4. 当たれば、ラベル `needs-kou-approval` を付け、理由（ファイルと規則）を PR にコメント1本で書き、Issue で知らせる。自動マージが有効になっていたら取り消す。次の push で該当の変更が無くなれば、ラベルを外して自動マージの対象に戻る。
5. Kou が中身を確かめて、よければ自分で `kou-approved` ラベルを付ける。**付けたのが `koteikara` 本人のときだけ**止めるのを上書きして通す。新しい push があると `kou-approved` は外れ、もう一度判定する。

自動マージの対象は、base が `main`、作成者が `koteikara` か `github-actions[bot]`、フォークでない PR だけです。

### 止める条件（どれか1つでも当たれば止める）

規則としきい値は `tools/guardrail/config.json` にまとめてあります（このファイルも安全柵の対象です）。

| 規則 | 止めるもの |
| --- | --- |
| ワークフロー・CI・安全柵（デプロイ設定を含む） | `.github/**` のすべての変更（追加・変更・削除・名前変更）。`tools/guardrail/**`。エージェントへの決まりと安全柵の説明（`AGENTS.md`・`CLAUDE.md`・`docs/deploy-policy.md`）。`package.json` の `check`・`check:*` で、元の `&&` でつないだコマンドが消えた・書き換わったもの（検証を足すだけなら通す。`--expected-count` の数を変えるのも「書き換え」なので止まる）。`tools/validate-*.js(.mjs)`・`tools/check-*.js(.mjs)` の削除（名前変更を含む） |
| シークレット・認証 | ファイル名が `.env`・`.env.*`・`*.pem`・`*.key`・`*secret*`・`*credential*`。`tools/hotels/.env.example`、`workers/**/wrangler.jsonc`・`wrangler.toml` の変更。足された行に `secrets.*` の参照、トークンらしき文字列、ワークフローの `permissions` の書き込み権限 |
| 大きな削除・破壊的な削除 | `public/**`・`workers/**` のファイルの削除と名前変更（名前変更は削除として扱う）。1つの PR で削除・名前変更が 5 件以上。`public/data/**/*.json` の配列の要素数が base より 10% 以上減ったとき（元が 15 件以上の配列だけ。ホテル候補のような小さい配列は毎週増減するため） |
| 外部への送信・購入 | コードの足された行に、`api.github.com` 以外への POST 等の送信（`fetch` の `method`、`curl` の送信、`sendBeacon`、フォームの POST、Python の `requests.post` など）、メール（`smtp`・`sendmail`・`nodemailer`）、SNS・通知（X、Instagram、LINE、Slack・Discord の webhook など）や決済（Stripe、PayPal など）の API。補助的な検知なので、誤検知より見逃しを避ける向きに倒している |
| コード変更のレビュー | データ以外の変更が 10 ファイルか 300 行を超えたとき（`code_review.mode` が `always` なら、データ以外の変更があれば必ず） |
| 判定できない | 変更一覧が取れない・件数が合わない、差分も前後の中身も読めない、JSON を読めない、スクリプトが例外で落ちた |

### なぜ pull_request_target で、PR のコードを動かさないのか

（公開リポジトリでは、GitHub が 2026-12-02 から `pull_request_target` を既定で止めています。このワークフローだけに許す設定が要ります。「Kou が1回だけ行う設定」の 0。）

`pull_request` で動かすと、PR 側で書き換えたワークフローや判定スクリプトが動き、安全柵を自分で外せてしまいます。
そこで `pull_request_target` で main 側の `tools/guardrail/` だけを動かし、PR の変更一覧と中身は GitHub API から「データ」として読みます（PR のコードはチェックアウトも実行もしない）。
判定結果を check run ではなく commit status にしているのは、`pull_request_target` のチェックを必須チェックとして安定して扱うためです。

### 気をつけること

* **エージェントも `koteikara` のアカウントで動きます。** 仕組みの上では、Kou 本人が付けた `kou-approved` とエージェントが付けたものを見分けられません。エージェントは `kou-approved` を付けない決まりです（`AGENTS.md`「PR・マージ・確認の決まり」）。
* PR を出すと、CI が通った時点でマージされ本番へ出ます。作業の途中で PR を出さないでください。
* 判定の自己テストは `npm run check:guardrail`（`check:static` から呼ぶ）。作り物の PR で止める・通すを確かめます。外部の Action がコミットハッシュで固定されているかも、ここで確かめます（`tools/guardrail/check-pinned-actions.mjs`）。

### AI のレビューの扱い

AI のレビューは、決まった手段の検査に足す「追加の目」です。必須チェックにも、安全柵の判定にも入れません。
回すなら、実装したのとは別の AI（例: Codex）に、読むだけで PR を見てもらい、気づいたことをコメントか Kou への報告で返してもらいます。
AI が「問題なし」と言っても、それだけでは通りません。AI が問題を見つけたときは、直すか、Kou が判断します。
いまはワークフローとしては組み込んでいません（API キーを置くと「外部への送信」と「シークレット」が増えるため）。組み込むときは別の PR で、Kou の承認を経て行います。

### 外部の Action の固定

ワークフローが使う外部の Action は、タグ（`@v7` など）ではなくコミットハッシュで固定します（タグは持ち主が付け替えられるため）。行末に元のタグを `# v7` のように残します。
ハッシュは、実際に動いた実行の記録（「Download action repository ... (SHA: ...)」）から取りました。
例外は `tools/guardrail/config.json` の `pinned_actions.allow` に理由と一緒に書きます。いまは `import-production-files.yml` の `actions/upload-artifact@v7` だけです（v7 になってから一度も実行されておらず、ハッシュを実行記録から確かめられないため。次に動かしたときの記録で固定します）。
上げるときは、新しいタグのハッシュに書き換える PR を出します（`.github/**` の変更なので Kou の承認で止まります）。

## 自動の本番反映

`.github/workflows/deploy-production.yml`（ワークフロー名「本番サーバーデプロイ」）は、手動実行に加えて自動でも動きます。

* **きっかけ**: `main` への push で Static Checks が成功したとき（`workflow_run`）。自動のときは `confirm` の `DEPLOY` 入力を求めません。`main` 以外からは動きません。
* **反映が要るかの判断**: その push の先頭コミットがまだ `main` の先頭で、本番の公開ファイルが `main` と食い違うときだけ反映します（`tools/guardrail/verify-production.mjs --mode diff`）。文書だけの変更なら食い違いが無いので何もしません。順番待ちのまま取り消された前の実行の分も、ここで拾えます。
* **古い main を後から反映しない**: 反映するコミットを最初に1つに決め、全ジョブがそれを使います。アップロードの直前にもう一度 `main` の先頭を取り直し、進んでいたら上げずに新しい push の実行に任せます。`concurrency: production-deploy` で順番に流れます。
* **流れは変えていません**: スカッド事前検証 → 本番の全ファイルを暗号化して退避 → `npm run check:static` → FTP アップロード（1回落ちたら10秒後につなぎ直し）。
* **反映後の確認（ジョブ「反映後の確認」）**: `public/` の全ファイル（そのマージで変わったファイルを含む）を本番から `?t=<時刻>` 付きで取り、反映したコミットの同じファイルと sha256 で照合します（`AGENTS.md` の確認 7 と同じ方法）。`index.html`・`timeline.html`・`squad.html` が 200 を返すかも見ます。`.` で始まるファイル（`.htaccess` など）は Web から取れないので照合しません。反映直後で合わないときは30秒待って1回だけ取り直します。
* **完了の印**: 「デプロイしました」では完了にしません。アップロードの前に、反映するコミットへ commit status `本番反映` を pending で付け、反映後の確認が通ってはじめて success にします（ジョブ「完了の印を付ける」）。どこかが落ちたら failure です。エージェントが「本番に出た」と報告するのも、この印が success になってからです。
* **失敗したら**: ジョブを落とし、Issue で知らせます（失敗したジョブ名、実行へのリンク、退避物 `production-backup-<run_id>` の場所）。**自動でロールバックはしません。** 戻すかどうかは Kou が決めます（戻し方は「GitHub Actionsによるデプロイ」）。
* JavaScript まで動くかの確認（`npm run check:production`）は、これまでどおり手で行います（「反映後にブラウザで確かめる」）。
* Cloudflare Worker（`workers/quiz-events/**`）のデプロイは、これまでどおり別のワークフローが自動で行います。

### 自動取り込みの PR と CI（2026-12-19 に原因を確認）

`github-actions[bot]` が作った取り込み PR では、Static Checks が「ジョブ0件の失敗」や「承認が要る（action_required）」になっていました。
原因は GitHub の仕様変更です（2026-06-11 の changelog「Bot-created pull requests can run workflows if approved」）。**`github-actions[bot]` が作った PR のワークフローは、書き込み権限のある人が承認するまで動きません。**
承認されないまま翌日の取り込みで古い PR が閉じられ、その時点で「失敗」に変わっていました（例: #499 が 2026-12-19 17:26:22 UTC に閉じられ、1秒後に実行が failure になった）。

対処として、取り込み PR（`ticket-sales-sync.yml`・`hotels-sync.yml`）と自動マージの有効化を、Kou の細粒度トークン `SANGA_AUTOMATION_TOKEN` で行います。
こうすると PR の作成者が `koteikara` になり、CI が承認なしで動きます。
また、`GITHUB_TOKEN` で自動マージを有効にすると、マージの push で `main` のワークフロー（Static Checks・Pages・本番反映・Worker）が動かない（`GITHUB_TOKEN` が起こしたイベントはワークフローを起動しない）ため、自動の本番反映にもこのトークンが要ります。
トークンが無いあいだは、取り込み PR はこれまでどおり `GITHUB_TOKEN` で作られ、自動マージは有効にならず、Issue で知らせます。

## Kou が1回だけ行う設定

実装の PR ではリポジトリの設定を変えていません。Kou が GitHub の画面で次を行います。**0〜3 がそろうまで、自動マージは有効になりません**（安全柵が設定を確かめ、足りなければ Issue で知らせる）。
**0 を済ませ、安全柵（`guardrail`）が実際に動くのを確かめてから 2 を設定します。** 0 の前に 2 で `guardrail` を必須にすると、`guardrail` が付かないので、どの PR もマージできなくなります。

0. **安全柵のワークフローに `pull_request_target` を許す**: GitHub は 2026-12-02 から、公開リポジトリの `pull_request_target` を既定で止めています（changelog「pull_request_target blocked by default December 2」）。許すまで、`自動マージの安全柵` は `startup_failure`（ジョブ0件）で終わります（2026-12-21 に #504 で2回起きた）。
   * リポジトリの `Settings` → 左の `Actions` → `Policies` で、新しいポリシーを作る。
   * 対象（ターゲット）を、ワークフロー `.github/workflows/auto-merge-guardrail.yml` だけに絞る。リポジトリ全体には許さない（ほかのワークフローを `pull_request_target` で動かせないようにするため）。
   * 許すイベント（Restrict events）に `pull_request_target` を入れて保存する。
   * 済んだら、開いている自分の PR に push するか、ラベルを付け外しして、`自動マージの安全柵` の実行が `startup_failure` にならず、PR に commit status `guardrail` が付くことを確かめる。
1. **自動マージを許可する**: リポジトリの `Settings` → `General` → 「Pull Requests」欄の **「Allow auto-merge」** にチェックを入れる。
2. **`main` の保護ルール**: `Settings` → `Rules` → `Rulesets` → `New ruleset` → `New branch ruleset`。
   * Ruleset Name: 例 `main-auto-merge`
   * Enforcement status: **Active**
   * Target branches: `Add target` → `Include default branch`
   * **「Require status checks to pass」** にチェック → `Add checks` で **`静的検証`** と **`guardrail`** を追加する（`guardrail` は commit status。一覧に出ないときは名前を打ち込む）。
   * `スカッド事前検証` は必須にしない（文書だけの変更では省略されるため。本番反映の中では必ず実行される）。
   * **「Require a pull request before merging」** にチェックを入れ、「Required approvals」は **0** にする。これで `main` への直接 push ができなくなる（すべて PR を通る）。承認数を 0 にするのは、データの PR の自動マージを止めないため（承認が要る変更は安全柵が `needs-kou-approval` で止める）。
   * **「Block force pushes」** と **「Restrict deletions」** にチェックを入れる。
   * 「Bypass list」には誰も足さない（Kou 自身も足さない。足すと、Kou のアカウントで動くエージェントも素通りできてしまう）。
   * 一番下の `Create` で保存する。
3. **トークン `SANGA_AUTOMATION_TOKEN` を作って登録する**:
   * GitHub の右上のアイコン → `Settings` → `Developer settings` → `Personal access tokens` → `Fine-grained tokens` → `Generate new token`。
   * Repository access: **Only select repositories** → `koteikara/Sanga` だけ。
   * Permissions（Repository permissions）: **Contents: Read and write**、**Pull requests: Read and write**。ほかは付けない。
   * 有効期限を付け、切れる前に作り直す（切れると取り込み PR が `GITHUB_TOKEN` で作られ、自動マージが失敗して Issue で知らせが届く）。
   * できたトークンを、リポジトリの `Settings` → `Secrets and variables` → `Actions` → `New repository secret` で、名前 `SANGA_AUTOMATION_TOKEN` として登録する。
4. **Actions の権限**: `Settings` → `Actions` → `General` → 「Workflow permissions」は変えなくてよい（各ワークフローが `permissions` を明示している）。「Allow GitHub Actions to create and approve pull requests」は、トークンが無いときの取り込み PR の作成に使うので、いまの設定のままにする。
5. ラベル `needs-kou-approval`・`kou-approved`・`automation-alert` は、無ければワークフローが作る。手で作るなら `Issues` → `Labels` → `New label`。

## サーバー上のリポジトリ外ファイル

FTPアップロードはサーバー上の `.ftp-deploy-sync-state.json` を基準に差分を反映します。リポジトリ外でサーバーへ直接置いたファイルは、この状態ファイルに載っていないため同期の管理外にあり、状態ファイルの内容によっては次回デプロイで削除される可能性があります。

該当するファイルは `docs/production-import.md` の手順でリポジトリへ取り込み、正本を `public/` に一本化してください。取り込み処理は本番に対して読み取りだけを行い、デプロイは行いません。

## 予想スカッド変更時の追加確認

`public/squad.html`、スカッド用CSS/JavaScript、`players.json` を変更した場合は `docs/ai/SQUAD_BROWSER_CHECKLIST.md` に従います。PR時と本番デプロイ前は `.github/workflows/squad-checks.yml` が次を自動実行します。

```bash
node --check public/assets/squad-builder.js
node --check public/assets/squad-formations.js
node --check public/assets/squad-sample-players.js
node tools/validate-players.js
node tools/validate-squad-contract.mjs
node tools/check-squad-layout.mjs
```

Chromiumレイアウトはスタメン11人を配置した状態で、幅320px・375px・420px、控え0人・5人・9人・12人、17フォーメーション、8スタイルを検証します。いずれかが失敗した場合、本番デプロイはFTPアップロードへ進みません。iPhone SafariのPNG生成やタッチ操作は自動検証の対象外なので、変更内容に応じて実機確認します。

## 本番反映前の確認手順

### 1. ローカル検証

本番へアップロードする前に、リポジトリ内で次の確認を行います。

```bash
node tools/validate-matches.js
node tools/export-matches-review.js
node --check public/assets/app.js
```

確認観点:

* `node tools/validate-matches.js` が成功する。
* `public/data/matches.json` の日程データが57件である（うち `is_visible: false` の7件は画面に出ない）。
* ID、日付形式、日付範囲、候補日の昇順、注記番号、必須項目に問題がない。
* `node tools/export-matches-review.js` で確認用一覧を出力できる。
* `node --check public/assets/app.js` でJavaScript構文エラーが出ない。
* `public/data/matches.json` の日程データを意図せず変更していない。

### 2. GitHub Pagesでの画面確認

GitHub Pages上で `sanga202627season.html` を開き、本番反映前の表示・操作を確認します。

確認項目:

* GitHub Pagesで `sanga202627season.html` が表示できる。
* JSON由来の日程カードが表示される。
* 日程カードが38件表示される。
* 2026 / 2027 の年見出しが表示される。
* 第16節が「未定」と表示される。
* 注記付き日程が正しく表示される。
* カードタップで枠色が変わる。
* リロード後もタップ状態がLocalStorageに保存され、復元される。
* 表示列変更が動作する。
* 表示列変更の選択状態がLocalStorageに保存され、リロード後も復元される。
* 使い方ダイアログが開閉できる。
* 使い方ダイアログはキーボード操作や閉じる操作で大きな問題がない。
* 保存内容削除ボタンが動作し、カードタップ状態と表示列設定を削除できる。
* PC表示で大きな崩れがない。
* スマートフォン幅で表示が破綻しない。
* 日程、対戦相手、会場、時刻、注記の表示が意図通りである。

## 本番アップロード対象ファイル

スターレンタルサーバーへアップロードする対象は、原則として `public/` 配下のファイルのみです。

最低限、次のファイルをアップロード対象にします。

* `public/sanga202627season.html`
* `public/assets/style.css`
* `public/assets/app.js`
* `public/data/matches.json`

必要に応じて、次のファイルもアップロード対象にします。

* `public/index.html`
* `public/.nojekyll`

アップロード時は、サーバー上の公開ディレクトリに合わせて、`public/` の中身を公開先へ配置します。リポジトリ管理用のディレクトリやファイルをまとめてアップロードしないでください。

## 本番サーバーへアップロードしてはいけないもの

次のファイル・ディレクトリ・情報は、本番サーバーへアップロードしない方針です。

* `.git/`
* `.github/`
* `docs/`
* `tools/`
* `workers/`（Cloudflare Worker のコード。`docs/workers.md`）
* `README.md`
* `AGENTS.md`
* 認証情報
* `.env`
* サービスアカウントJSON
* FTP、SSH、APIキー、トークン類
* その他、公開サイトの表示に不要な開発・運用管理用ファイル

## キャッシュ対策

CSSとJavaScriptの参照には、必ずバージョンクエリ（`?v=a21e3b0e` の形）を付けます。**付け忘れると、中身を直しても再訪した人には古いファイルが使われ続けます。**

版数は手で決めません。`tools/asset-versions.mjs` が参照先ファイルの内容のSHA-256（先頭8桁）を書き込みます。内容から決まるため、**中身を変えれば必ず版数が変わり、変えていないファイルの版数は変わりません。**

* CSS・JavaScriptを変更したら `npm run fix:asset-versions` を実行し、書き換わった参照も一緒にコミットする。
* `npm run check:static` に含まれる `tools/check-static-assets.mjs` が、参照側に書かれた `?v=` と実ファイルの内容ハッシュを突き合わせます。**上げ忘れはここで必ず落ちます。**
* 対象は公開HTMLの `href` / `src` だけでなく、`public/assets/` 配下のJavaScriptが静的importで読む相対パスも含みます（HTML側のクエリはimport先まで効かないため）。`public/assets/vendor/` は第三者のコードなので書き換えず、参照先としてだけ扱います。
* 参照が入れ子になっている場合（`index-nebula.js` が `index-motion.js` を読むなど）は、内側の版数が変わると外側の内容も変わるため、変化がなくなるまで繰り返して揃えます。

実際に `public/assets/app.js` からCDN依存を外したとき、参照側の版数を上げ忘れていました。そのまま反映していたら、再訪した人には古い（CDNを読む）JavaScriptが使われ続けるところでした。日付と連番を手で書いていたころは、この上げ忘れを検証で止められませんでした。

## 本番反映手順

1. 反映前の本番ファイルを退避する（`deploy-production.yml` で反映する場合はWorkflowが自動で行う）。
2. GitHub Pagesで確認済みのファイルと、アップロード予定ファイルが一致していることを確認する。
3. `public/sanga202627season.html`、`public/assets/style.css`、`public/assets/app.js`、`public/data/matches.json` をアップロードする。
4. 必要な場合のみ、`public/index.html` と `public/.nojekyll` もアップロードする。
5. ブラウザで本番URLを開き、反映後確認を行う。

## 本番反映後の確認項目

本番反映後は、PC表示だけでなく必ずスマートフォン表示でも確認します。

確認項目:

* 本番URLで `sanga202627season.html` が表示できる。
* JSON由来の日程カードが表示される。
* 日程カードが38件表示される。
* 2026 / 2027 の年見出しが表示される。
* 第16節が「未定」と表示される。
* 注記付き日程が正しく表示される。
* カードタップで枠色が変わる。
* リロード後もタップ状態がLocalStorageに保存され、復元される。
* 表示列変更が動作する。
* 使い方ダイアログが動作する。
* 保存内容削除ボタンが動作する。
* CSSやJavaScriptの読み込みエラーがない。
* `public/data/matches.json` 相当のJSON読み込みエラーがない。
* スマートフォン幅で表示が破綻していない。

予想スカッドを変更した場合は、追加で次を確認します。

* 本番URLで `squad.html` が表示できる。
* フォーメーション、選手選択、保存、画像生成の主要操作を確認できる。
* スタイルの件数と並び順が現行仕様に一致する（2026-08-21時点では8種類で、「シンプル」が最下段）。
* CSS/JavaScriptが対象HTMLのバージョンクエリ付きで読み込まれている。
* ページ由来のJavaScriptエラーがない。
* iPhone SafariのPNG生成とタッチ操作は、自動検証の成功だけで完了扱いにせず、変更内容に応じて実機確認する。

## 反映後にブラウザで確かめる

```bash
npm run check:production
```

本番のファイルをそのまま手元に落とし、`localhost` で配ってブラウザに読ませます。
**本番と同じバイト列を、JavaScript込みで動かします。** 読み込み失敗と実行時エラーを拾います。

なぜ回り道をするのか。**この作業環境のChromiumは、外部のHTTPSへ出られません。**
`curl` も Node の `fetch` も通るのに、Chromiumだけが握手の途中で切られます
（外向きプロキシへのトンネルが落ちる）。原因は基盤側にあり、こちらでは直せません。
ポスト量子鍵交換・QUIC・HTTP/2を切る、TLS1.2を上限にする、証明書エラーを無視する、
どれも効きませんでした。2026-09-09に確認しています。

`curl` で本文を見るだけでは、JavaScriptが動くかどうかは分かりません。
落ちていても200は返ります。だからブラウザに読ませます。

前もって落とすのは、HTML・CSS・JavaScriptに書かれた参照だけです。
`data/hotels/${id}.json` やJSONに書かれた画像のように、**ページが動いてから組み立てるパス**は
拾えません。そこで、手元に無いファイルをページが求めたら、そのとき本番から取って配ります。
本番にも無ければ `HTTP 404: <パス>` として数えます。CSSのコメントに書いたパスは読みません。

外部のオリジン（画像の配信元など）へのリクエストは、上の事情で届かないので止めて、
失敗に数えません。外部の資源が読めるかどうかは、この確認では分かりません。

**見られないものもあります。** 本番サーバーが返すヘッダ（MIMEタイプ・リダイレクト・
キャッシュ）、HTTPSそのもの、実オリジンに依存する挙動。**同じファイル、違う置き場所**
なので、そこは別物です。**実機での確認を置き換えるものではありません。**

既定では時系列と案内ページを見ます。ページ名を並べれば対象を変えられます。

```bash
node tools/check-production-pages.mjs squad.html calendar.html away.html home.html
node tools/check-production-pages.mjs --base https://koteikara.github.io/Sanga  # Pagesを見る
node tools/check-production-pages.mjs --keep    # 落としたファイルを残す
```

本番へ取りに行くので `npm run check` には入れていません。反映後に手で呼びます。

## ロールバック方針

問題が出た場合にすぐ戻せるよう、反映前の本番ファイルを必ず退避します。Workflowで反映した場合は、その実行のアーティファクトが退避物です。

* 問題が出た場合は、直前のHTML/CSS/JS/JSONへ戻します。
* `matches.json` のみの不具合であれば、前回の `matches.json` に戻します。
* JavaScript不具合で日程が表示できない場合は、`app.js` を前回版に戻します。
* CSS不具合で表示が崩れる場合は、`style.css` を前回版に戻します。
* HTML構造の不具合でページ全体に影響がある場合は、`sanga202627season.html` を前回版に戻します。
* 複数ファイルの組み合わせで不具合が出た場合は、バックアップした直前一式へ戻します。
* ロールバック後も、本番URLとスマートフォン表示で再確認します。

## 注意事項

* この手順書は、本番反映前後の確認と手動アップロード対象を整理するためのものです。
* この文書の作成・更新だけでは、本番サーバーへのアップロードは行いません。
* 認証情報が必要な作業は、リポジトリ内に認証情報を保存せず、安全な管理方法を別途利用します。

## GitHub Actionsによるデプロイ

本番サーバーへの反映は、GitHub Actionsのワークフロー `.github/workflows/deploy-production.yml`（「本番サーバーデプロイ」）から行います。マージ後に自動で動くほか（「自動の本番反映」）、GitHub Actions画面から手動でも実行できます。

このWorkflowは、アップロードの前に本番サーバー上の全ファイルを退避します（`backup` ジョブ）。
退避に失敗した場合はアップロードへ進みません。人手でのバックアップは不要です。

退避物は共通鍵で暗号化し、実行のアーティファクト `production-backup-<run_id>` として30日間保存します。
このリポジトリは公開でアーティファクトは誰でも取得できるため、平文では保存しません。
鍵はRepository Secretsの `BACKUP_PASSPHRASE` です。未設定の場合、Workflowはアップロードへ進まずに落ちます。

戻すときは、アーティファクトを取得して次のように展開します。

```bash
gpg --batch --decrypt --passphrase "<BACKUP_PASSPHRASE>" \
  --output production-backup.tar.gz production-backup.tar.gz.gpg
tar -xzf production-backup.tar.gz
# files/ 配下がサーバーのその時点の内容
```

### Repository Secretsの登録

GitHubのリポジトリ画面で、次のRepository Secretsを登録します。実値はリポジトリへコミットせず、GitHub Secretsにのみ保存します。

必須:

* `STAR_SERVER_HOST`: スターレンタルサーバーのFTPホスト名
* `STAR_SERVER_USER`: FTPユーザー名
* `STAR_SERVER_PASSWORD`: FTPパスワード
* `STAR_SERVER_REMOTE_DIR`: `public/` の中身を配置するサーバー側ディレクトリ
* `BACKUP_PASSPHRASE`: 退避物を暗号化する共通鍵。任意の長い文字列を作って登録します。戻すときに必要なので、パスワード管理ツールなどGitHub以外の場所にも控えておきます。

自動マージ・自動の本番反映に必要（無いあいだは自動マージが有効にならない）:

* `SANGA_AUTOMATION_TOKEN`: Kou の細粒度トークン（`koteikara/Sanga` だけ、Contents と Pull requests の読み書き）。作り方は「Kou が1回だけ行う設定」。

任意:

* `STAR_SERVER_PORT`: FTPポート番号。未設定時は `21` を使います。
* `STAR_SERVER_PROTOCOL`: FTP方式。未設定時は `ftp` を使います。

登録手順:

1. GitHubで対象リポジトリを開く。
2. `Settings` → `Secrets and variables` → `Actions` を開く。
3. `Repository secrets` の `New repository secret` を選ぶ。
4. 上記のSecret名と値を1件ずつ登録する。
5. 登録後もSecretの値は画面上で再表示できないため、必要に応じて安全な場所で管理する。

### 流す前に、他のセッションが動いていないか確かめる

（手で流すときの節です。自動の本番反映は、反映するコミットを決めて順番に流し、`main` が進んでいれば古いものを上げないので、この確認は要りません。）

複数のセッションで並行して作業していると、**本番デプロイが重なります。**
2026-09-08 に実際に重なりました。11秒差で2本が並び、片方を取り下げています。

ワークフローは `concurrency: production-deploy` / `cancel-in-progress: false` なので、
壊れはしません。順番待ちになるだけです。ただし2本目は、**同じ中身に対して暗号化退避と
FTP同期をもう一度やり直します。** 意味のない往復で、その間ずっと本番に触っています。

もっと困るのは、どちらの実行が誰のものか分からなくなることです。両方のセッションが
同じ実行を自分のものだと思い込み、片方は確認したつもりで誰も確認していない、
という抜けが起きます。実際に起きかけました。

流す前に、次を確かめます。

1. **`main` の先頭が、自分が最後にマージしたコミットか。**
   先にほかのコミットが乗っていたら、直前まで別のセッションが作業しています。
   ```bash
   git fetch origin main && git log --oneline origin/main -5
   ```
2. **デプロイのワークフローが走っていないか。** `queued` や `in_progress` の実行があれば、
   それが終わるまで待ちます。GitHubの `Actions` → `本番サーバーデプロイ` で見えます。
3. **自分の作業ぶんより先のコミットがあるなら、利用者に一声かける。**
   自分の変更だけを流すことはできません。**`main` の先頭がまるごと出ます。**
   他のセッションの変更も一緒に本番へ行くので、それでよいかを確かめます。

先が乗っていたときに伝えることは3つです。いま流すと何が一緒に出るか、
その部分を自分は確認していないこと、どちらのセッションが流すか決めてほしいこと。

**取り下げるときは、走っている方に任せます。** 同じコミットなら結果は変わりません。
先行しているものが失敗したときだけ、改めて起動します。

### 手動実行手順

1. シークレット `BACKUP_PASSPHRASE` が登録されていることを確認する。退避はWorkflowが自動で行う。
2. **他のセッションが動いていないか確かめる**（前節）。`main` の先頭と、走っているデプロイの有無を見る。
3. デプロイ対象の `main` のcommit SHAを確認し、記録する。**このSHAは、あとで「どの実行が自分のものか」を照合する手がかりになる。**
4. GitHubで対象リポジトリを開く。
5. `Actions` タブを開く。
6. `本番サーバーデプロイ` ワークフローを選ぶ。
7. `Run workflow` を選ぶ。
8. 対象ブランチに `main` を選ぶ。
9. `confirm` に `DEPLOY` と入力する。
10. `Run workflow` を実行し、実行URLを記録・共有する。
11. **一覧に自分の実行が1本だけであることを確認する。** 同じ時刻に2本並んでいたら、
    どちらが自分のものか（作成時刻で照合する）を確かめ、重複していれば後発を取り下げる。
12. 確認入力、スカッド事前検証、日程JSON・JavaScript検証、FTPアップロード、反映後の確認（本番と main の sha256 照合）がすべて成功したことを確認する。
13. `npm run check:production` を実行し、JavaScriptが動くことを確かめる（前節）。
14. 本番URLで表示と操作を確認する。**自分が変更していない部分も一緒に出ているので、
    そこを誰が確認するかをはっきりさせる。**

`confirm` が `DEPLOY` 以外の場合、ワークフローは確認入力の検証で停止し、アップロードは行いません。

### ワークフロー内の検証

ワークフローは最初に、実行元が `main` であり、手動のときは確認入力が `DEPLOY` であることを確認します（自動のときは Static Checks が成功した `main` の push であることを確認します）。続いて再利用可能な `squad-checks.yml` でスカッドの構文、データ、静的契約、Chromiumレイアウトを検証し、最後に日程JSONと年間スケジュール用JavaScriptを検証します。

いずれかの確認が失敗した場合は、FTPアップロードのジョブを開始しません。

### アップロード範囲

GitHub ActionsのFTPアップロードでは、`local-dir` を `./public/` に限定します。そのため、サーバーへ送る対象は `public/` 配下の公開用ファイルのみです。

検証用のプロトタイプは `public/` に置かず、リポジトリ直下の `experiments/` だけを正本にしています。`exclude` 設定はActionの既定除外を上書きするため、`.git` 系と `node_modules` を明示的に列挙しています。

公開対象から外したいファイルは、`exclude` に足すのではなく `public/` から取り除きます。除外したファイルは同期の比較対象から外れるだけで、サーバー上の実物は残るためです。

少なくとも次の公開用ファイルがアップロード対象に含まれます。

* `public/sanga202627season.html`
* `public/assets/style.css`
* `public/assets/app.js`
* `public/data/matches.json`

次のリポジトリ管理用ファイルやディレクトリは、アップロード対象に含めません。

* `.git/`
* `.github/`
* `docs/`
* `tools/`
* `README.md`
* `AGENTS.md`

## デプロイ時トラブル対応メモ

GitHub Actionsによる本番デプロイで問題が発生した場合は、エラーメッセージとアップロード先の対応関係を確認します。FTPホスト、ユーザー名、パスワード、サーバーパスなどの実値は、手順書やログに記載せず、GitHub Secretsで管理します。

### `制御接続がタイムアウトしました。` / `Timeout (control socket)`

**接続そのものが立たない**症状です。押し直せば通ります。

2026-09-16までのデプロイ12回のうち4回が最初の1回で落ち、4回とも再実行で通りました。
落ちる場所は毎回違います（退避3回・アップロード1回）。特定の手順の問題ではなく、
スターレンタルサーバーへのFTP接続が不安定だということです。

原因候補:

* 相手サーバーの一時的な混雑または接続数の制限。
* GitHub Actionsのランナーから相手までの経路の問題。

対応（2026-09-17に自動化済み。ふつうは人が押し直す必要はありません）:

* **退避**（`tools/fetch-production-files.mjs`）は、回線側の失敗なら10秒・20秒空けて最大3回つなぎ直します。
  木を途中から再開できないので、**毎回まっさらからやり直します**（退避は2分ほどなので損は小さい）。
* **アップロード**（`FTP-Deploy-Action`）は他社のActionで中へ手が入らないため、
  同じ手順をワークフローにもう一度置いています。1回目に `continue-on-error` を付け、
  落ちたときだけ10秒待って2回目を実行します。2回目が落ちればジョブも落とします。

**つなぎ直すのは回線側の失敗だけです。** FTPコマンドが拒否された場合（`530 Login incorrect` など）は
1回で止めます。ログインの失敗を繰り返すと、相手のサーバーで締め出される恐れがあるためです。

3回とも落ちる場合は一過性ではありません。Secretsの値と、サーバー側の障害情報を確認してください。

### `server-dir should be a folder (must end with /)`

原因:

* `STAR_SERVER_REMOTE_DIR` の末尾に `/` がない。

対応:

* `STAR_SERVER_REMOTE_DIR` は必ず `/` で終わる値にする。
* FTPログイン直後のディレクトリ直下へアップロードする場合は `./` を指定する。

例:

```text
STAR_SERVER_REMOTE_DIR=./
```

または

```text
STAR_SERVER_REMOTE_DIR=public_html/
```

### `FTPError: 530 Login incorrect.`

原因候補:

* `STAR_SERVER_HOST` が違う。
* `STAR_SERVER_USER` が違う。
* `STAR_SERVER_PASSWORD` が違う。
* FTPユーザー名の形式がサーバー管理画面の表示と違う。
* FTPではなくFTPS指定が必要な可能性がある。

対応:

* Secretsの値は再表示できないため、怪しい場合は再登録する。
* FTPホストには `https://` や末尾 `/` を付けない。
* 管理画面に表示されているFTPユーザー名をそのまま使う。
* 必要に応じて `STAR_SERVER_PROTOCOL` や `STAR_SERVER_PORT` を設定する。

### アップロード成功ログが出ても公開URLに反映されない

原因:

* `STAR_SERVER_REMOTE_DIR` が公開ディレクトリではない場所を指している。
* FTPログイン直後の場所と、Web公開ディレクトリが異なる。

対応:

* FTP上で `.ftp-deploy-sync-state.json` が作成された場所を確認する。
* その場所に `sanga202627season.html`、`assets/`、`data/` があるか確認する。
* 公開URLに対応するディレクトリを `STAR_SERVER_REMOTE_DIR` に指定する。
* FTPログイン直後のディレクトリ直下が公開先であれば `./` を指定する。

### 初回デプロイ時の `.ftp-deploy-sync-state.json`

* 初回デプロイ時にFTP Deploy Actionが同期状態管理用に作成するファイルです。
* 次回以降は差分アップロードに使われます。
* 原則として削除しません。

### 同期が削除できるのは記録済みのファイルだけ

FTP Deploy Actionは `.ftp-deploy-sync-state.json` に記録されたファイルだけを比較対象にします。このActionがアップロードしたことのないファイルは認識されず、リポジトリ側に無くても削除されません。ログの `Server Files:` はサーバー上の実ファイル数ではなく、記録済みの件数です。

サーバーへ直接置いたファイルを消したい場合は、FTPで手動削除します。詳しい経緯と実測値は `docs/production-inventory-audit.md` の「FTP同期が削除できる範囲」を参照してください。

### Node 20 非推奨警告

* 現時点ではアップロード成功可否の直接原因ではありませんでした。
* 今後GitHub Actionsや利用Action側の更新が必要になる可能性があります。
* 継続的に出る場合は、利用しているActionやNode設定の更新を検討します。
* この警告は `SamKirkland/FTP-Deploy-Action@v4.4.0` など、Action自体が動くNodeについてのものです。2026-10-22 に `actions/setup-node` の `node-version` を `'24'`（`check-latest: true`）へ上げましたが、これは検証スクリプトが使うNodeであり、Action自体のNodeは変わりません。
