# Cloudflare Workers

確認日: 2026-12-06

このリポジトリに置く Cloudflare Workers の一覧と、置き場所・デプロイの決まりです。いまは `sanga-quiz-events` の1つだけです。

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 全体の決まり（置き場所、secret、デプロイ） | 共通の決まり |
| クイズの計測の受け口 | sanga-quiz-events |
| 初回のデプロイで分かったこと（Analytics Engine の有効化など） | 初回のデプロイ（2026-12-05 に済み） |
| GitHub Actions から初めて出したときの結果 | GitHub Actions からの最初のデプロイ（2026-12-06 に済み） |
| 次にデプロイするとき（GitHub Actions。2026-12-06 から） | 次からのデプロイ |
| デプロイに要る secret の作り方（最初の1回） | 最初の設定（Kou が1回だけ） |
| 無料枠を超えたとき | 無料枠（アカウント全体） |

## 共通の決まり

- Worker のコードは `workers/<名前>/` に置く。`public/` の外なので、本番のスターレンタルサーバー（FTP は `./public/` だけを上げる）にも GitHub Pages にも出ない。
- 依存（`wrangler`）は Worker ごとの `package.json` / `package-lock.json` に置く。ルートの `package.json` は依存を持たないまま。
- アカウント ID、API トークン、ログインに使うメールアドレスは、リポジトリ・PR・コミットに書かない。`wrangler whoami` の出力も貼らない。
- secret が要る Worker を足すときは `wrangler secret put` で入れ、`.dev.vars*` / `.env*` はコミットしない（ルートと Worker の `.gitignore` で外している）。
- **デプロイは GitHub Actions の `.github/workflows/deploy-quiz-events-worker.yml` から行う**（2026-12-06 の決定。それまでは手元からの `npx wrangler deploy` で、初回は同じ本体を Cloudflare API の PUT で上げた。下の「初回のデプロイ」）。main への push で `workers/quiz-events/` が変わったとき（PR のマージを含む）に自動で動き、Actions の画面から手で流すこともできる（main からだけ）。
- **`workers/quiz-events/` を変える PR のマージは、そのまま本番の Worker のデプロイになる。** マージは Kou の指示があるときだけにする。サイトの本番反映（`deploy-production.yml`）は Worker を上げず、Worker のワークフローはサイト（`public/`）を上げない。サイトの本番デプロイの OK は、Worker のデプロイの OK にはならない。
- Cloudflare の API トークンとアカウント ID は、GitHub のリポジトリの secret（`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`）に置く（2026-12-06 の決定）。ワークフロー・リポジトリ・PR・ログに値を書かない。
- workers.dev のサブドメインはアカウントに既にある `koteikara` を使う。新しく作らない・変えない。ダッシュボードでの操作（Analytics Engine の有効化、データセットの作成など）は Kou が行い、こちらからはしない。
- 検査はルートの `npm run check:workers`（`check:static` から呼ぶ）。PR の CI は `wrangler` を入れずに、`node --check` と `node:test` だけで確かめる。`wrangler` を入れるのはデプロイのワークフローだけ（`workers/quiz-events/package-lock.json` の版を `npm ci` で入れる）。

## sanga-quiz-events

クイズの回答とシェアボタンの押下を、Workers Analytics Engine に数える受け口です。何を受けて何を書くかは `docs/quiz-events.md`。

| 項目 | 値 |
| --- | --- |
| 置き場所 | `workers/quiz-events/`（`src/index.js`、`src/schema.js`、`test/`、`wrangler.jsonc`） |
| Worker の名前 | `sanga-quiz-events` |
| 公開 URL | `https://sanga-quiz-events.koteikara.workers.dev`（secret ではない。送信ヘルパー `public/assets/quiz-events.js` に書いてある） |
| 状態（2026-12-06） | **デプロイ済み**。いまのバージョン ID は `fee365fb-e64b-4591-967f-0c186841fcd7`（2026-12-06 11:47 JST、GitHub Actions から。下の「GitHub Actions からの最初のデプロイ」）。初回は 2026-12-05 20:45 JST（バージョン ID `36077059-6834-4b7b-8441-f906980319b9`）。2026-12-06 にリポジトリの `src/schema.js` へ足した値の候補（ヒント `proOnly`、対象の年代 `era1994`〜`era2025`）は、このデプロイで本番に出た。データセット `sanga_quiz_events` はあり、入っているのは確かめの1行だけ（本物の回答は0件）。送信ヘルパーを読むのはクイズのページ `career-quiz.html` だけ（2026-12-05。本番に出るのはサイトのデプロイのあと） |
| バインディング | `EVENTS`（Analytics Engine、データセット `sanga_quiz_events`）、`EVENTS_LIMIT`（レート制限、`namespace_id` は `"1201"`、60秒に300回。2026-12-05 のデプロイでは Free でも付いた。無くても動く） |
| workers.dev | 有効。初回のアップロードで、API の既定どおりプレビュー（`previews_enabled`）も有効になった（`wrangler.jsonc` に `preview_urls` が無いため）。本番の計測 URL とは別に、バージョンごとのプレビュー URL が付きうる |
| vars | `ALLOWED_ORIGIN`（`https://sangasanga.stars.ne.jp`、完全一致）、`ALLOWED_QUIZZES`（`career-quiz`。クイズの名前が Career Path SANGA に決まった 2026-12-05 以降もこの識別子のまま）、`MAX_QUESTION`（`100`。仮） |
| secret | 持たない |
| ログ | 呼び出しごとのログ（invocation log）は止めている。`console.log` はしない。`console.error` は固定のコード（`E_RATELIMIT`、`E_NO_DATASET`、`E_WRITE`）だけ（`test/worker.test.mjs` が確かめる） |

### 手元で動かす（デプロイではない）

```bash
cd workers/quiz-events
npm ci
npx wrangler dev
```

`http://localhost:8787/` に、`docs/quiz-events.md` の「手元での確かめ方」の `curl` を送ります。手元の Analytics Engine は書き込みを受けても何も表示しません。レート制限は、同じ本文の POST を続けて送ると約300回で 429 になります（2026-12-05、wrangler 4.171.0。350回を約3秒で送ると、手元では2回とも300回が 204・50回が 429、別の環境では297回が 204・53回が 429）。レート制限は拠点ごとの概算なので、何回目で 429 になるかは正確ではありません。書き込む中身と 429 の扱いは `npm run check:workers` のテストで確かめます。

### 初回のデプロイ（2026-12-05 に済み）

- **Analytics Engine の有効化が先に要った。** 公式の説明では、データセットはダッシュボードで作らなくても最初の書き込みで作られる。ただし、アカウントで Workers Analytics Engine を有効にしていないと、デプロイそのものが拒否される。2026-12-05、有効にする前のアップロードは HTTP 403、エラーコード 10089（`You need to enable Analytics Engine`）で拒否された。Kou がダッシュボードで有効にし、データセット `sanga_quiz_events`（バインディング `EVENTS`）を「Create Dataset」で作ったあと、同じ本体のアップロードが通った。
- **反映の方法。** 手元の `npx wrangler deploy` ではなく、wrangler 4.171.0 が送るのと同じ本体（`index.js` と metadata。バインディング、`compatibility_date`、`observability`）を、Cloudflare API の PUT で上げた。バージョン ID は `36077059-6834-4b7b-8441-f906980319b9`（2026-12-05 20:45 JST）。
- **レート制限のバインディングは Free でも付いた**（拒否されなかった。`namespace_id` `"1201"`、60秒に300回）。
- **workers.dev は有効。** このとき API の既定で `previews_enabled` が true になった（`wrangler.jsonc` に `preview_urls` が無い初回と同じ動き）。
- **確かめの1行（Kou の OK のあと）。** 2026-12-05 20:47:27 JST に、本番のオリジンを名乗って1件だけ送った（`quiz_answered`、`quiz` `career-quiz`、`runId` 10000、`q` 100、`result` `skip`）。応答は 204。2回目は送っていない。SQL API では、直後は遅れ（約2分）で0件、20:49 ごろに1行見えた（`blob1` `quiz_answered`、`blob3` `skip`、`double1` 100、`double2` 10000、`_sample_interval` 1）。`SHOW TABLES` に `sanga_quiz_events` が出る。`docs/quiz-events.md` の集計の SQL 3本（`double2 < 10000` / `double4 < 10000`）は、この1行を除いて、本物の回答は0件。
- **読み取り。** Cloudflare のコネクタ経由の SQL API でも読めた（トークンを別にチャットへ貼る必要はなかった）。トークンとアカウント ID をリポジトリ・PR・コミットに書かない決まりは変わらない。
- 2026-12-05 21:03 JST、書き込みの起きない `OPTIONS`（許可オリジン）を1回送り、204 と `Access-Control-Allow-Origin` が返ることを確かめた（本番の URL で受け口が動いている）。

### GitHub Actions からの最初のデプロイ（2026-12-06 に済み）

- PR #447 のマージ（2026-12-06 11:46 JST）で、ワークフローが自動で動いた。すべてのステップが通った（`check:workers` は受け口 23 件・送信ヘルパー 17 件）。
- 新しいバージョン ID は `fee365fb-e64b-4591-967f-0c186841fcd7`（「Cloudflare へデプロイ」の完了は 11:47 JST）。2026-12-06 に足した値の候補（`proOnly`、`era1994`〜`era2025`）は、ここで本番に出た。
- 最後の `OPTIONS` は 1 回目で 204。確かめの書き込みは送っていない。
- wrangler が「前回は script API で上げた Worker を上書きする」という警告を出した。初回を Cloudflare API の PUT で上げたためで、止まらずに上がった。次からは出ない見込み。

### 次からのデプロイ（GitHub Actions。2026-12-06 から）

ワークフローは `.github/workflows/deploy-quiz-events-worker.yml`（Actions の画面では「クイズの計測 Worker のデプロイ」）です。

1. **動くとき。** main への push で `workers/quiz-events/` の中が変わったとき（PR のマージを含む）。手で流すときは、Actions の画面でこのワークフローを選び、「Run workflow」で `main` を選ぶ。main 以外からは、手で流しても最初の確認で止まる。
2. **すること。** 実行元が main か、secret が2つあるかを確かめる → `npm run check:workers` → `workers/quiz-events/` で `npm ci` → `npx wrangler deploy`（`WRANGLER_SEND_METRICS=false`）→ 書き込みの起きない `OPTIONS` で受け口が 204 を返すかを見る（10秒おきに6回まで）。
3. **見るところ。** 実行の結果は Actions の画面。新しいバージョン ID は「Cloudflare へデプロイ」の出力に出る。secret が無いときは「secret があることを確認」で止まり、何も上げない。
4. レート制限の設定が拒否されたら、`wrangler.jsonc` の `ratelimits` を消してからデプロイする（コードはバインディングが無くても動く）。2026-12-05 のデプロイでは Free でも通ったので、将来拒否されたときの退避として残している。消したら、この表と `docs/quiz-events.md` も直す。
5. **確かめの書き込みは2026-12-05 に送済み。追加で送らない。** 集計の SQL は、`runId` 10000 の行がこの1行だけであることを前提に除いている。デプロイのあとに受け口が動いているかは、書き込みの起きない `OPTIONS` で確かめる（ワークフローも同じものを送る）。

   ```bash
   curl -i -X OPTIONS https://sanga-quiz-events.koteikara.workers.dev/ -H 'Origin: https://sangasanga.stars.ne.jp'   # 204
   ```

6. 読み取りは、Kou が Account Analytics Read のトークンを渡したとき、または Cloudflare のコネクタ経由の SQL API で行う。トークンとアカウント ID は環境変数で使い、リポジトリ・PR・コミットに書かない。2026-12-05 の確かめで使った SQL:

   ```bash
   curl -s "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/analytics_engine/sql" \
     -H "Authorization: Bearer $CF_AE_TOKEN" --data "SHOW TABLES"
   curl -s "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/analytics_engine/sql" \
     -H "Authorization: Bearer $CF_AE_TOKEN" \
     --data "SELECT timestamp, blob1, blob2, blob3, double1, double2, _sample_interval
             FROM sanga_quiz_events
             WHERE blob1 = 'quiz_answered' AND double2 = 10000
             LIMIT 10 FORMAT JSON"
   ```

   書き込んでから見えるまで遅れがある（2026-12-05 は約2分）。見えなければ、数分おいて読み直す（送り直さない）。

設定（`wrangler.jsonc`）を変えたときも、main にマージしてワークフローが通るまで、本番の Worker は変わりません。

### 最初の設定（Kou が1回だけ）

ワークフローが使う secret を2つ作ります。値はチャット・PR・コミット・Issue に貼りません。

1. **API トークン（`CLOUDFLARE_API_TOKEN`）。** Cloudflare のダッシュボードで、右上のアカウントのメニュー →「My Profile」→「API Tokens」→「Create Token」→ テンプレート「Edit Cloudflare Workers」。「Account Resources」は SANGA TOOLBOX を置いているアカウントだけを選び、「Zone Resources」もそのアカウントのゾーンに絞る。作ったトークンは1回しか表示されない。
   - このトークンは、同じアカウントのほかの Worker（4つ）も書き換えられる。Cloudflare のトークンは Worker ごとには絞れないため。
2. **アカウント ID（`CLOUDFLARE_ACCOUNT_ID`）。** ダッシュボードの「Workers & Pages」の概要の画面の右側に出る「Account ID」。ダッシュボードの URL の `dash.cloudflare.com/` のすぐ後ろの32文字も同じ値。`wrangler.jsonc` には書かない（このリポジトリは公開のため）。
3. **GitHub の secret。** リポジトリの「Settings」→「Secrets and variables」→「Actions」→「New repository secret」で、上の2つを `CLOUDFLARE_API_TOKEN`・`CLOUDFLARE_ACCOUNT_ID` の名前で入れる（2026-12-06 の決定）。
   - リポジトリの secret は、main 以外のブランチに置いたワークフローからも読める。読める範囲を main だけに絞りたくなったら、「Environments」で環境（例: `cloudflare-workers`）を作ってデプロイできるブランチを `main` だけにし、secret を環境の側へ移して、ワークフローの job に `environment:` を足す。
4. Actions の画面で「クイズの計測 Worker のデプロイ」を `main` で1回流し、最後の確認まで通ることを見る。

トークンを作り直したときは、secret の値を入れ替えるだけでよい（ワークフローは変えない）。

### 手元からのデプロイ（予備）

GitHub Actions が使えないときだけ、Kou の明示的な OK のあとに手元から出す。

1. `wrangler whoami` で、手元が SANGA TOOLBOX を置いている Cloudflare アカウントを指していることを確かめる（出力はどこにも貼らない）。違っていたら止める。
2. `cd workers/quiz-events && npm ci && npx wrangler deploy`
3. main と違うコードを出さない（出したあとに main へマージすると、ワークフローがもう一度出す）。

## 無料枠（アカウント全体）

- Workers Free は、アカウント全体で1日10万リクエスト（0:00 UTC＝09:00 JST に戻る）。同じアカウントの既存の Worker（4つ）と分け合う。
- 超えた日は Error 1027 になり、この計測も、同じアカウントのほかの Worker も、その日は止まる。課金はされない（カードを登録していない）。
- レート制限で弾いたリクエストも呼び出しに数える前提で考える。レート制限は Analytics Engine への書き込み量を抑えるだけで、1日10万の保護にはならない。

## 関連文書

- クイズの計測の中身: `docs/quiz-events.md`
- サイトの本番デプロイ（FTP）: `docs/deploy-policy.md`
- プライバシーポリシー: `public/privacy.html`（「1-2. クイズの回答の集計」）
