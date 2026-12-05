# Cloudflare Workers

確認日: 2026-12-05

このリポジトリに置く Cloudflare Workers の一覧と、置き場所・デプロイの決まりです。いまは `sanga-quiz-events` の1つだけです。

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 全体の決まり（置き場所、secret、デプロイ） | 共通の決まり |
| クイズの計測の受け口 | sanga-quiz-events |
| 無料枠を超えたとき | 無料枠（アカウント全体） |

## 共通の決まり

- Worker のコードは `workers/<名前>/` に置く。`public/` の外なので、本番のスターレンタルサーバー（FTP は `./public/` だけを上げる）にも GitHub Pages にも出ない。
- 依存（`wrangler`）は Worker ごとの `package.json` / `package-lock.json` に置く。ルートの `package.json` は依存を持たないまま。
- アカウント ID、API トークン、ログインに使うメールアドレスは、リポジトリ・PR・コミットに書かない。`wrangler whoami` の出力も貼らない。
- secret が要る Worker を足すときは `wrangler secret put` で入れ、`.dev.vars*` / `.env*` はコミットしない（ルートと Worker の `.gitignore` で外している）。
- **デプロイは Kou が明示的に頼んだときだけ**、手元から `npx wrangler deploy` で行う。GitHub Actions からは出さない（ワークフローに Cloudflare のトークンを置かない）。サイトのマージや本番デプロイの OK は、Worker のデプロイの OK にはならない。
- workers.dev のサブドメインはアカウントに既にある `koteikara` を使う。新しく作らない・変えない。データセットなどもダッシュボードで作らない。
- 検査はルートの `npm run check:workers`（`check:static` から呼ぶ）。CI は `wrangler` を入れずに、`node --check` と `node:test` だけで確かめる。

## sanga-quiz-events

クイズの回答とシェアボタンの押下を、Workers Analytics Engine に数える受け口です。何を受けて何を書くかは `docs/quiz-events.md`。

| 項目 | 値 |
| --- | --- |
| 置き場所 | `workers/quiz-events/`（`src/index.js`、`src/schema.js`、`test/`、`wrangler.jsonc`） |
| Worker の名前 | `sanga-quiz-events` |
| 公開 URL | `https://sanga-quiz-events.koteikara.workers.dev`（secret ではない。送信ヘルパー `public/assets/quiz-events.js` に書いてある） |
| 状態（2026-12-05） | コードだけ。**まだデプロイしていない**。データセットもまだ無い |
| バインディング | `EVENTS`（Analytics Engine、データセット `sanga_quiz_events`。最初の書き込みで自動で作られる）、`EVENTS_LIMIT`（レート制限、`namespace_id` は `"1201"`、60秒に300回。無くても動く） |
| vars | `ALLOWED_ORIGIN`（`https://sangasanga.stars.ne.jp`、完全一致）、`ALLOWED_QUIZZES`（`career-quiz`。仮の識別子）、`MAX_QUESTION`（`100`。仮） |
| secret | 持たない |
| ログ | 呼び出しごとのログ（invocation log）は止めている。`console.log` はしない。`console.error` は固定のコード（`E_RATELIMIT`、`E_NO_DATASET`、`E_WRITE`）だけ（`test/worker.test.mjs` が確かめる） |

### 手元で動かす（デプロイではない）

```bash
cd workers/quiz-events
npm ci
npx wrangler dev
```

`http://localhost:8787/` に、`docs/quiz-events.md` の「手元での確かめ方」の `curl` を送ります。手元の Analytics Engine は書き込みを受けても何も表示しません。レート制限は、同じ本文の POST を続けて送ると約300回で 429 になります（2026-12-05、wrangler 4.171.0。350回を約3秒で送ると、手元では2回とも300回が 204・50回が 429、別の環境では297回が 204・53回が 429）。レート制限は拠点ごとの概算なので、何回目で 429 になるかは正確ではありません。書き込む中身と 429 の扱いは `npm run check:workers` のテストで確かめます。

### デプロイ（Kou の明示的な OK のあと）

1. `wrangler whoami` で、手元が SANGA TOOLBOX を置いている Cloudflare アカウントを指していることを確かめる（出力はどこにも貼らない）。違っていたら止める。
2. `cd workers/quiz-events && npm ci && npx wrangler deploy`
3. レート制限の設定が Free で拒否されたら、`wrangler.jsonc` の `ratelimits` を消してからデプロイする（コードはバインディングが無くても動く）。消したら、この表と `docs/quiz-events.md` も直す。
4. **書き込みの確かめ（1件だけ）。この送信は本番のデータセットへの書き込みなので、Worker のデプロイの OK とは別に、Kou の OK を取ってから行う。** 本番のオリジンを名乗って次の1件を送り、204 が返ることを確かめる。データセット `sanga_quiz_events` は、この最初の書き込みで作られる。2回以上は送らない。

   ```bash
   curl -i -X POST https://sanga-quiz-events.koteikara.workers.dev/ \
     -H 'Origin: https://sangasanga.stars.ne.jp' -H 'Content-Type: text/plain' \
     --data '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":10000,"q":100,"result":"skip"}'   # 204
   ```

   `runId` 10000（上限）・`q` 100（上限）・`skip` は、実際の回答と見分けるための値。集計の SQL は、この行を `double2 < 10000` で除く（`docs/quiz-events.md`「集計の読み方」）。
5. **読み取りの確かめ。Kou が Account Analytics Read のトークンを渡したときだけ行う。** トークンとアカウント ID は環境変数で使い、リポジトリ・PR・コミットに書かない。確かめること:
   - `SHOW TABLES` に `sanga_quiz_events` が出る。
   - 4 の1行が見える（`blob1` が `quiz_answered`、`blob3` が `skip`、`double1` が 100、`double2` が 10000）。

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

   すぐに見えなければ、数分おいて読み直す（送り直さない）。

設定（`wrangler.jsonc`）を変えたときも、デプロイするまで本番の Worker は変わりません。

## 無料枠（アカウント全体）

- Workers Free は、アカウント全体で1日10万リクエスト（0:00 UTC＝09:00 JST に戻る）。同じアカウントの既存の Worker（4つ）と分け合う。
- 超えた日は Error 1027 になり、この計測も、同じアカウントのほかの Worker も、その日は止まる。課金はされない（カードを登録していない）。
- レート制限で弾いたリクエストも呼び出しに数える前提で考える。レート制限は Analytics Engine への書き込み量を抑えるだけで、1日10万の保護にはならない。

## 関連文書

- クイズの計測の中身: `docs/quiz-events.md`
- サイトの本番デプロイ（FTP）: `docs/deploy-policy.md`
- プライバシーポリシー: `public/privacy.html`（「1-2. クイズの回答の集計」）
