# Cloudflare Workers

確認日: 2026-12-06

このリポジトリに置く Cloudflare Workers の一覧と、置き場所・デプロイの決まりです。いまは `sanga-quiz-events` の1つだけです。

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 全体の決まり（置き場所、secret、デプロイ） | 共通の決まり |
| クイズの計測の受け口 | sanga-quiz-events |
| 初回のデプロイで分かったこと（Analytics Engine の有効化など） | 初回のデプロイ（2026-12-05 に済み） |
| 次にデプロイするとき | 次からのデプロイ |
| 無料枠を超えたとき | 無料枠（アカウント全体） |

## 共通の決まり

- Worker のコードは `workers/<名前>/` に置く。`public/` の外なので、本番のスターレンタルサーバー（FTP は `./public/` だけを上げる）にも GitHub Pages にも出ない。
- 依存（`wrangler`）は Worker ごとの `package.json` / `package-lock.json` に置く。ルートの `package.json` は依存を持たないまま。
- アカウント ID、API トークン、ログインに使うメールアドレスは、リポジトリ・PR・コミットに書かない。`wrangler whoami` の出力も貼らない。
- secret が要る Worker を足すときは `wrangler secret put` で入れ、`.dev.vars*` / `.env*` はコミットしない（ルートと Worker の `.gitignore` で外している）。
- **デプロイは Kou が明示的に頼んだときだけ**、手元から `npx wrangler deploy` で行う（`sanga-quiz-events` の初回は、同じ本体を Cloudflare API の PUT で上げた。下の「初回のデプロイ」）。GitHub Actions からは出さない（ワークフローに Cloudflare のトークンを置かない）。サイトのマージや本番デプロイの OK は、Worker のデプロイの OK にはならない。
- workers.dev のサブドメインはアカウントに既にある `koteikara` を使う。新しく作らない・変えない。ダッシュボードでの操作（Analytics Engine の有効化、データセットの作成など）は Kou が行い、こちらからはしない。
- 検査はルートの `npm run check:workers`（`check:static` から呼ぶ）。CI は `wrangler` を入れずに、`node --check` と `node:test` だけで確かめる。

## sanga-quiz-events

クイズの回答とシェアボタンの押下を、Workers Analytics Engine に数える受け口です。何を受けて何を書くかは `docs/quiz-events.md`。

| 項目 | 値 |
| --- | --- |
| 置き場所 | `workers/quiz-events/`（`src/index.js`、`src/schema.js`、`test/`、`wrangler.jsonc`） |
| Worker の名前 | `sanga-quiz-events` |
| 公開 URL | `https://sanga-quiz-events.koteikara.workers.dev`（secret ではない。送信ヘルパー `public/assets/quiz-events.js` に書いてある） |
| 状態（2026-12-06） | **デプロイ済み**（2026-12-05 20:45 JST、バージョン ID `36077059-6834-4b7b-8441-f906980319b9`）。2026-12-06 にリポジトリの `src/schema.js` へ値の候補（ヒント `proOnly`、対象の年代 `era1994`〜`era2025`）を足した。**本番に出るのは次のデプロイのあと**（Kou の OK は 2026-12-06 に出ている）。データセット `sanga_quiz_events` はあり、入っているのは確かめの1行だけ（本物の回答は0件）。送信ヘルパーを読むのはクイズのページ `career-quiz.html` だけ（2026-12-05。本番に出るのはサイトのデプロイのあと） |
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

### 次からのデプロイ（Kou の明示的な OK のあと）

1. `wrangler whoami` で、手元が SANGA TOOLBOX を置いている Cloudflare アカウントを指していることを確かめる（出力はどこにも貼らない）。違っていたら止める。アカウントで Workers Analytics Engine が有効になっていること（2026-12-05 に有効化済み。無効だとアップロードが 403・10089 で拒否される）。
2. `cd workers/quiz-events && npm ci && npx wrangler deploy`
3. レート制限の設定が拒否されたら、`wrangler.jsonc` の `ratelimits` を消してからデプロイする（コードはバインディングが無くても動く）。2026-12-05 のデプロイでは Free でも通ったので、将来拒否されたときの退避として残している。消したら、この表と `docs/quiz-events.md` も直す。
4. **確かめの書き込みは2026-12-05 に送済み。追加で送らない。** 集計の SQL は、`runId` 10000 の行がこの1行だけであることを前提に除いている。デプロイのあとに受け口が動いているかは、書き込みの起きない `OPTIONS` で確かめる。

   ```bash
   curl -i -X OPTIONS https://sanga-quiz-events.koteikara.workers.dev/ -H 'Origin: https://sangasanga.stars.ne.jp'   # 204
   ```

5. 読み取りは、Kou が Account Analytics Read のトークンを渡したとき、または Cloudflare のコネクタ経由の SQL API で行う。トークンとアカウント ID は環境変数で使い、リポジトリ・PR・コミットに書かない。2026-12-05 の確かめで使った SQL:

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

設定（`wrangler.jsonc`）を変えたときも、デプロイするまで本番の Worker は変わりません。

## 無料枠（アカウント全体）

- Workers Free は、アカウント全体で1日10万リクエスト（0:00 UTC＝09:00 JST に戻る）。同じアカウントの既存の Worker（4つ）と分け合う。
- 超えた日は Error 1027 になり、この計測も、同じアカウントのほかの Worker も、その日は止まる。課金はされない（カードを登録していない）。
- レート制限で弾いたリクエストも呼び出しに数える前提で考える。レート制限は Analytics Engine への書き込み量を抑えるだけで、1日10万の保護にはならない。

## 関連文書

- クイズの計測の中身: `docs/quiz-events.md`
- サイトの本番デプロイ（FTP）: `docs/deploy-policy.md`
- プライバシーポリシー: `public/privacy.html`（「1-2. クイズの回答の集計」）
