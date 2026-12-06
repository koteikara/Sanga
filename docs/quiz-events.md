# クイズの計測（quiz-events）

確認日: 2026-12-06

クイズの「何問目に、正解・不正解・スキップ」と「どのシェアボタンを押したか」（と、1回を遊び終えたときの点数）を、
Cloudflare Workers Analytics Engine に数える仕組みの現行仕様です。人ごとの ID を持たず、Cookie もブラウザへの保存も使いません。

## 状態（2026-12-06）

| 部分 | 状態 |
| --- | --- |
| 受け口の Worker `workers/quiz-events/`（`sanga-quiz-events`） | **デプロイ済み**（初回は 2026-12-05 20:45 JST。`https://sanga-quiz-events.koteikara.workers.dev/`。経緯は `docs/workers.md`「初回のデプロイ」）。2026-12-06 に値の候補へヒント `proOnly` と対象の年代 `era1994`〜`era2025` を足し、同じ日の 11:47 JST に GitHub Actions から出した（`docs/workers.md`「GitHub Actions からの最初のデプロイ」）。2026-12-06 からは、`workers/quiz-events/` を変える PR のマージで出る |
| データセット `sanga_quiz_events` | ある（Kou がダッシュボードで Analytics Engine を有効にし、「Create Dataset」で作った）。入っているのは確かめの1行だけ（2026-12-05 20:47:27 JST、`runId` 10000）。本物の回答は0件 |
| 送信ヘルパー `public/assets/quiz-events.js` | ある。読むのはクイズのページ `career-quiz.html`（Career Path SANGA）だけ。2026-12-06 14:26 JST にサイトを本番へデプロイしたので、本番のホストから本物の送信が始まった |
| `quiz_answered` / `quiz_share_clicked`（v1） | クイズのページ（Q3）が呼ぶ。答えたとき・「わからない」を押したとき（`result` は `skip`）に `quiz_answered`（2026-12-06 にクイズの難易度をなくしたので、`difficulty` は送らない）、結果画面の X・LINE・端末の共有・コピーで `quiz_share_clicked`。結果の画像のモーダル（2026-12-05）は、新しい種類を足さずに `native`（`navigator.share` で画像を渡したとき）と `x`（PC で画像を保存して X を開いたとき）を送る。画像のダウンロードとモーダルを開くだけでは送らない |
| `quiz_finished`（v2） | 受け口とヘルパーがある。呼ぶのは結果画面と偏差値の PR（Q4）から。2026-12-06 からのクイズの設定（ヒント `proOnly`、対象の年代）は、受け口とヘルパーの値の候補に足した（2026-12-06）。本番の Worker も受ける（2026-12-06 11:47 JST のデプロイから。下の「v2」） |
| プライバシーポリシー | `public/privacy.html`「1-2. クイズの回答の集計」と、表の「Cloudflare（Workers Analytics Engine）」の行。クイズのページ（Q3）で「準備中」の一文を外し、クイズの名前（Career Path SANGA）とページ（`career-quiz.html`）を書いた。結果の画像はブラウザの中で作り、どこへも送らないことを「1-2」の最後の 1 文に書いた（2026-12-05。画像は計測でもない）。2026-12-06 に、送らなくなった「難易度」を記録する項目から外し、「スキップ」を「わからない」にした。最終更新日はデプロイする日に直す |
| 集計（Cifra） | SQL の例だけ（下の「集計の読み方」）。集計を自動で回す仕組み、統計ファイルの更新は作っていない |

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 何を数えて、何を数えないか | 数えるもの・数えないもの |
| 送る本文の形 | イベントのスキーマ |
| `runId` とは何か | runId |
| Analytics Engine のどの列に何が入るか | 行への割り当て |
| 受け口の応答 | 受け口の動き |
| ページから呼ぶ関数 | 送信ヘルパー |
| 数字の読み方（SQL） | 集計の読み方 |
| 取れないこと、欠けること | 限界 |
| 無料枠 | 無料枠 |
| 仮の値と未確認のこと | 仮の値・未確認 |
| 名前や上限を変えるとき | 変えるときに触る場所 |

## 数えるもの・数えないもの

数えるもの（すべて、決まった値の中から選ぶもの）:

- 何問目に答えたか（`q`）、その結果（正解・不正解・スキップ（画面では「わからない」））。選んだ難易度は 2026-12-06 まで（クイズの難易度をなくしたので、いまは送らない）
- ページを開いてからの回の番号（`runId`）
- シェアボタンを押したこと、押したボタンの種類（X・LINE・コピー・端末の共有）
- 1回を遊び終えたときの合計点・正解数・問題数・ヒントのモード・対象（`quiz_finished`。送るのは Q4 から）

数えないもの（送らない・書かない）:

- Cookie、ブラウザに保存する ID、端末の ID、セッションの ID
- IP アドレス、ブラウザの種類（User-Agent）、国、参照元、ページの URL とそのクエリ
- 時刻（Analytics Engine が行に付ける `timestamp` だけ）、画面の大きさ、名前、選手 ID、どの問を何枠で当てたか

Analytics Engine の行には `dataset`・`timestamp`・`_sample_interval`・`index1`・`blob1`〜`blob20`・`double1`〜`double20` の列しか無いので、こちらが書かない限り IP やブラウザの種類が行に入ることはありません。

**「シェアされた数」は取れません。** 取れるのは「シェアボタンが押された回数」だけで、押した後に実際に投稿したかは分かりません。表やメモでも「シェアボタンを押した回数」と書きます。

**「1人が何問まで解いたか」は出せません。** 人ごとの ID を持たないためです。出せるのは「1問目に答えた回数、2問目に答えた回数、…」という問題番号ごとの回数で、その減り方を「どこでやめたか」の段差として読みます。

## 送り先と流れ

```text
クイズのページ（本番 https://sangasanga.stars.ne.jp/ のときだけ）
  → window.SangaQuizEvents.answered(...) など（public/assets/quiz-events.js）
  → navigator.sendBeacon（本文は JSON の文字列。text/plain;charset=UTF-8 の単純リクエストで、プリフライトなし）
  → https://sanga-quiz-events.koteikara.workers.dev/
  → Origin・形・値を確かめ、通ったものだけ writeDataPoint
  → Analytics Engine のデータセット sanga_quiz_events（保持は3か月）
```

公開 URL は secret ではありません。sendBeacon は応答を読めないので、CORS のヘッダーで守るのではなく、受け口で Origin を必ず照合します。

## イベントのスキーマ

本文は JSON（UTF-8、1 KB まで）。イベントごとに許す版（`v`）と欄が決まっていて、表にない欄、そのイベントで使わない欄、型の違う値（`"3"`、`3.5`、`"1"` など）、知らないイベント、版とイベントの食い違い（`v: 2` の `quiz_answered`、`v: 1` の `quiz_finished`）は、すべて捨てます（書かずに 400）。

### v1: `quiz_answered` と `quiz_share_clicked`

```json
{ "v": 1, "event": "quiz_answered", "quiz": "career-quiz", "runId": 1, "q": 3, "result": "correct", "difficulty": "normal" }
{ "v": 1, "event": "quiz_share_clicked", "quiz": "career-quiz", "target": "x" }
```

| 欄 | 型 | 許す値 | 必須 |
| --- | --- | --- | --- |
| `v` | 数値 | `1` だけ | 両方 |
| `event` | 文字列 | `quiz_answered` / `quiz_share_clicked` | 両方 |
| `quiz` | 文字列 | Worker の `ALLOWED_QUIZZES`（カンマ区切り）に含まれるもの。形は `^[a-z0-9-]{1,32}$` | 両方 |
| `runId` | 整数 | 1〜`MAX_RUN_ID`（10000。`src/schema.js` の定数） | `quiz_answered` のみ（必須）。`quiz_share_clicked` には付けない |
| `q` | 整数 | 1〜`MAX_QUESTION`（Worker の vars。仮に 100） | `quiz_answered` のみ（必須） |
| `result` | 文字列 | `correct` / `incorrect` / `skip` | `quiz_answered` のみ（必須） |
| `difficulty` | 文字列 | `easy` / `normal` / `hard` / `mixed` | `quiz_answered` のみ（任意） |
| `target` | 文字列 | `x` / `line` / `copy` / `native`（Web Share API） | `quiz_share_clicked` のみ（必須） |

`difficulty` の送り方（2026-12-05、Kou 決定）: 2026/2027シーズンのチームなど難易度を選ばない設定では送らない。OB・全員の「学生時代のみ」（むずかしいが無い）でも、選んだ値を送る。「指定なし（混ぜる）」は `mixed`。

2026-12-06 からは、Career Path SANGA に難易度が無いので、どの設定でも `difficulty` を送りません。受け口では任意の欄のままにしてあり（それまでに送った行と、受け口の検査を変えないため）、Worker は変えていません。集計で `blob4` が `""` の行は、2026-12-06 からの回か、2026/2027シーズンのチームの回です。

### v2: `quiz_finished`（呼ぶのは Q4 から）

```json
{ "v": 2, "event": "quiz_finished", "quiz": "career-quiz", "runId": 1, "score": 73, "correct": 8, "total": 10, "mode": "proOnly", "target": "era2010" }
```

| 欄 | 型 | 許す値 | 必須 |
| --- | --- | --- | --- |
| `v` | 数値 | `2` だけ | ○ |
| `event` | 文字列 | `quiz_finished` | ○ |
| `quiz` | 文字列 | v1 と同じ | ○ |
| `runId` | 整数 | 1〜`MAX_RUN_ID`（10000） | ○ |
| `score` | 整数 | 0〜100 | ○ |
| `correct` | 整数 | 0〜`total` | ○ |
| `total` | 整数 | 1〜`MAX_QUESTION` | ○ |
| `mode` | 文字列 | `school` / `pro` / `proOnly`（ヒント。`pro` は「学生時代＋プロ」、`proOnly` は「プロのみ」） | ○ |
| `target` | 文字列 | `current` / `ob` / `all` / `era1994` / `era1995` / `era2000` / `era2005` / `era2010` / `era2015` / `era2020` / `era2025`（対象。シェアの `target` とは別の意味。`ob` はクイズでは使わなくなったが、候補からは消さない） | ○ |
| `difficulty` | 文字列 | `easy` / `normal` / `hard` / `mixed` | 任意（送り方は v1 と同じ） |

整合の検査（だめなら 400）: `score ≤ 10 × total`、`correct ≤ score ≤ 10 × correct`（正解1問は最低1点・最高10点のため）。

2026-12-06 の Career Path SANGA の UX 改善で、設定の値が変わりました。受け口とヘルパーは次のように合わせてあります。

- ヒント（`mode`）に `proOnly`（プロのみ）が増えた。`pro` は「学生時代＋プロ」（それまでの「プロも含む」と同じ中身）のまま。
- 対象（`target`）は `current` / `era1994` / `era1995` / `era2000` / `era2005` / `era2010` / `era2015` / `era2020` / `era2025` / `all`。`ob` は使わなくなった（受け口の候補からは消さない。古い行を読むため）。
- `difficulty` は送らない。
- 送信ヘルパー `public/assets/quiz-events.js` と Worker の `workers/quiz-events/src/schema.js` の値の候補に、`proOnly` と年代の値を足した（2026-12-06）。クイズの設定（`career-quiz-core.js` の `MODES`・`TARGETS`）がすべて受け口の候補にあることを、`tools/check-quiz-events-client.mjs` が確かめる。
- **本番の Worker にも出ました**（2026-12-06 11:47 JST、GitHub Actions から。`docs/workers.md`「GitHub Actions からの最初のデプロイ」）。いまのクイズは `quiz_finished` をまだ送らないので、デプロイまでに欠けた行はありません。Q4 で送り始めるときに、Worker のデプロイを待つ必要はありません。
- 2030 年に年代 `era2030` を足すときは、クイズ・ヘルパー・受け口を同じ PR で直す（マージで Worker も出る。`docs/career-quiz.md`「設定」。直し忘れると上の検査が落ちる）。

## runId

`runId` は「ページを開いてからの回の番号」です。1 から始め、結果の面を離れるたび（「同じ設定でもう一度」「設定を変える」。2026-12-06 までは「もう一度遊ぶ」）に 1 増やします。ページの中のメモリだけで持ち、ブラウザには保存しません。ページを開き直すとまた 1 から始まり、多くの人が同じ 1 を送ります。セッションの ID でも端末の ID でもなく、人を見分けることはできません。

使い道は2つです。

- 同じ回の同じ問題を2回数えない（送信ヘルパーの重複除外のキーが `quiz` + `runId` + `q`）。
- 2回目の1問目を、1回目の1問目と取り違えて落とさない。

`runId` を増やすのは画面の側（`public/assets/career-quiz.js`）です。ページを開いたときに 1 で、結果の「同じ設定でもう一度」「設定を変える」を押すたびに 1 増やします。確かめの送信が使う 10000 には届かせず、9999 の回のあとに「もう一度遊ぶ」を押したら、そのページではもう `quiz_answered` を送りません（遊ぶことはできる。ページを開き直せば 1 に戻る）。`public/assets/career-quiz-core.js` はイベントを送らず、`runId` も持ちません。

## 行への割り当て

`src/schema.js` の `toDataPoint()` が、検証を通ったイベントを Analytics Engine の1行にします。`index1` はクイズの識別子（サンプリングの単位）。時刻は Analytics Engine が付けます。

| 列 | `quiz_answered` | `quiz_share_clicked` | `quiz_finished` |
| --- | --- | --- | --- |
| `index1` | `quiz` | `quiz` | `quiz` |
| `blob1` | `"quiz_answered"` | `"quiz_share_clicked"` | `"quiz_finished"` |
| `blob2` | `quiz` | `quiz` | `quiz` |
| `blob3` | `result` | `target`（ボタン） | `mode` |
| `blob4` | `difficulty`（無ければ `""`） | `""` | `difficulty`（無ければ `""`） |
| `blob5` | `"v1"` | `"v1"` | `"v2"` |
| `blob6` | — | — | `target`（対象） |
| `double1` | `q` | `0` | `score` |
| `double2` | `runId` | — | `correct` |
| `double3` | — | — | `total` |
| `double4` | — | — | `runId` |

既にある列の意味は変えません。足すときは空いている列に足し、版（`blob5`）の扱いをこの表に書きます。

## 受け口の動き

`workers/quiz-events/src/index.js`。上から順に判定します。

| 条件 | 応答 | 書くか |
| --- | --- | --- |
| パスが `/` 以外 | 404 | 書かない |
| `OPTIONS` | 許可オリジンなら 204（`Access-Control-Allow-Origin`、`-Methods: POST`、`-Headers: Content-Type`）、違えば 403 | 書かない |
| `POST` 以外 | 405（`Allow: POST, OPTIONS`） | 書かない |
| `Origin` が `ALLOWED_ORIGIN` と完全一致しない（無い場合も） | 403 | 書かない |
| `Content-Type` が `text/plain` か `application/json` で始まらない | 415 | 書かない |
| 本文が 1 KB（1024 バイト）を超える | 413 | 書かない |
| JSON（UTF-8）として読めない | 400 | 書かない |
| レート制限（`EVENTS_LIMIT`、固定キー `events`）に当たった | 429 | 書かない |
| スキーマに合わない | 400 | 書かない |
| 通った | 204（本文なし） | 1行書く |

どの応答にも `Vary: Origin` と `Cache-Control: no-store` を付け、許可オリジンのときだけ `Access-Control-Allow-Origin` を付けます。IP はレート制限のキーにも使いません。レート制限のバインディングが無ければ、その段を飛ばします。

## 送信ヘルパー

`public/assets/quiz-events.js` を読むと `window.SangaQuizEvents` に3つの関数ができます。どれも戻り値は無く、例外を投げず、`console` にも出しません。

| 関数 | 送るもの | 重複の扱い |
| --- | --- | --- |
| `answered({ quiz, runId, q, result, difficulty })` | `quiz_answered` | 同じ `quiz` + `runId` + `q` は1回だけ。`runId` が違えば同じ `q` をもう一度送る |
| `shareClicked({ quiz, target })` | `quiz_share_clicked` | 押すたびに送る。同じ `quiz` + `target` の1秒以内の連打は1回にまとめる |
| `finished({ quiz, score, correct, total, mode, target, difficulty, runId })` | `quiz_finished` | 同じ `quiz` + `runId` は1回だけ |

- 送るのは本番のホスト（`location.hostname` が `sangasanga.stars.ne.jp`）で、`ENDPOINT` が空でないときだけ。GitHub Pages の確認環境や手元では、関数はあっても何も送らない。
- 送信は `navigator.sendBeacon(ENDPOINT, JSON.stringify(本文))` だけ。sendBeacon の無いブラウザでは送らない（`fetch` に切り替えない）。
- 値は受け口と同じ規則で確かめ、だめなら送らない。`difficulty` が `undefined` か `null` なら、本文に `difficulty` を入れない（2026/2027シーズンのチームなど）。
- 呼び出し側が余分な欄を渡しても、本文には決まった欄しか入れない。ID・時刻・URL・画面の大きさは付けない。
- 重複の記録はページの中のメモリ（`Set` / `Map`）だけで、保存しない。sendBeacon が受け付けなかった（`false`）ときは記録せず、次の呼び出しで送り直せる。
- 識別子は `career-quiz` です。クイズの名前が Career Path SANGA に決まったあとも変えません（2026-12-05）。呼び出し側（`public/assets/career-quiz.js`）が `quiz` に渡します。

このファイルを読んでよいのはクイズのページ（`career-quiz.html`）だけで、`tools/check-static-assets.mjs` がほかのページから読んでいれば落とします（2026-12-05 から `career-quiz.html` が読む）。

## 集計の読み方

週報（Cifra）は、Cloudflare の SQL API を読み取り専用のトークンで使います。

準備（Kou）: Cloudflare ダッシュボード → My Profile → API Tokens → Create Custom Token → 権限は **Account | Account Analytics | Read** だけ、対象のアカウントを限定する。値は Cifra の保管場所にだけ渡す（チャットやリポジトリに貼らない）。アカウント ID もリポジトリに書かない。

数は `count()` ではなく `SUM(_sample_interval)` で数えます（書き込みが多いと間引かれ、残った行に重みが付くため）。時刻はタイムゾーンを第2引数で渡します。

**デプロイのあとの確かめの1行は数えません。** 2026-12-05 20:47:27 JST に、確かめとして `quiz_answered` を1件だけ書きました（`runId` 10000・`q` 100・`skip`。Kou の OK のあと。追加では送りません。`docs/workers.md`「初回のデプロイ」）。実際の回答ではないので、下の SQL は `runId` が 10000 の行を除きます。`runId` は「ページを開いてからの回の番号」で、実際に 10000 に届くことはまず無いため、この値を確かめの印にしています。

### 問題番号ごと・結果ごとの回答数（週、JST の月曜0時〜翌月曜0時）

```bash
curl -s "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $CF_AE_TOKEN" \
  --data "SELECT toUInt32(double1) AS q, blob3 AS result, SUM(_sample_interval) AS n
          FROM sanga_quiz_events
          WHERE blob1 = 'quiz_answered' AND blob2 = 'career-quiz'
            AND double2 < 10000
            AND timestamp >= toDateTime('2026-12-07 00:00:00', 'Asia/Tokyo')
            AND timestamp <  toDateTime('2026-12-14 00:00:00', 'Asia/Tokyo')
          GROUP BY q, result ORDER BY q, result FORMAT JSON"
```

- `double2 < 10000`: `double2` は `runId`。デプロイのあとの確かめの1行（`runId` 10000）を除く。

1問目の合計を「始めた回数」の目安、各問題の合計の落ち方を「どこでやめたか」の段差として読みます。

### シェアボタンの押下数（ボタン別）

```bash
--data "SELECT blob3 AS target, SUM(_sample_interval) AS n
        FROM sanga_quiz_events
        WHERE blob1 = 'quiz_share_clicked' AND blob2 = 'career-quiz'
          AND timestamp >= toDateTime('2026-12-07 00:00:00', 'Asia/Tokyo')
          AND timestamp <  toDateTime('2026-12-14 00:00:00', 'Asia/Tokyo')
        GROUP BY target ORDER BY n DESC FORMAT JSON"
```

- `runId` の条件は付けない: `quiz_share_clicked` の行には `runId` が無く（`double1` は 0、`double2` は書かない）、確かめの1行は `quiz_answered` なので、`blob1` の条件で既に外れる。見分ける印が無いので、確かめのためにシェアのイベントを送ることはしない。

表記は「シェアボタンを押した回数」です。

### 設定ごとの点数の回数・平均・ばらつき（quiz_finished、直近90日）

偏差値の統計（Q4 の `public/data/career-quiz-stats.json`）のもとになる数です。期間は直近90日（集計日を `to`、その89日前を `from` とし、両端を含む）、`total = 10` の回だけ、設定（`mode` × `target` × `difficulty`。`difficulty` は2026/2027シーズンのチームでは `""`、「指定なし」は `mixed`）ごとに出します。全期間の統計は出しません。例は集計日 2026-12-20（`from` 2026-09-22）。

```bash
--data "SELECT blob3 AS mode, blob6 AS target, blob4 AS difficulty,
               SUM(_sample_interval) AS n,
               SUM(_sample_interval * double1) / SUM(_sample_interval) AS mean,
               SUM(_sample_interval * double1) AS s1,
               SUM(_sample_interval * pow(double1, 2)) AS s2
        FROM sanga_quiz_events
        WHERE blob1 = 'quiz_finished' AND blob2 = 'career-quiz' AND blob5 = 'v2'
          AND double3 = 10
          AND double4 < 10000
          AND timestamp >= toDateTime('2026-09-22 00:00:00', 'Asia/Tokyo')
          AND timestamp <  toDateTime('2026-12-21 00:00:00', 'Asia/Tokyo')
        GROUP BY mode, target, difficulty ORDER BY mode, target, difficulty FORMAT JSON"
```

- `double4 < 10000`: `double4` は `runId`。確かめの送信には `runId` 10000 を使う決まりなので、`quiz_finished` で確かめる日が来ても除けるように付けておく（今の確かめの1行は `quiz_answered` で、`blob1` の条件でも外れる）。

- ばらつきは**母集団の標準偏差**（N で割る。標本の標準偏差は使わない）: `sd = √max(0, s2 / n − mean²)`。Analytics Engine の SQL には標準偏差の集計関数も `sqrt` も無い（2026-12-05、公式の SQL リファレンスで確認。`pow` はある）ので、`n`・`s1`・`s2` を受け取ってから計算する。N=1 なら 0。
- `mean` と `sd` は、サンプリングの重み（`_sample_interval`）を掛けた形で出している。
- `mixed` の行は「指定なし（混ぜる）」で遊んだ回だけで、やさしい・ふつう・むずかしいの行を足したものではない。
- この SQL を定期的に回す仕組みと、統計ファイルを書き換える仕組みは作っていない（Kou の OK 待ち）。2026-12-05 の確かめのあと、3本とも本物の回答は0件（確かめの1行は除かれる）。

### 読むときの注意

- データセットは 2026-12-05 からあり、`SHOW TABLES` に出ます。クイズのページが本番に出て送り始めるまでは確かめの1行だけで、本物の回答は0件です。その間の週は「計測開始前」と書きます。
- 確かめの1行が入った週に、回答数の表で `q` 100 の `skip` が1件出ていたら、`double2 < 10000` が抜けています。
- 1回の週報のクエリは数回で、Free の読み取り（1日1万回）に対して十分小さい。
- 保持は3か月で、後から遡れません。週報に数字を残します。

## 限界

- シェアボタンの押下は、投稿したことを意味しない。
- 人ごとの到達（1人が何問まで解いたか）は出せない。出せるのは問題番号ごとの回数。
- 保持は3か月。
- 書き込みが多いとサンプリング（間引き）がありうる。数は `SUM(_sample_interval)` で読む。
- 広告ブロッカーで止められたとき、sendBeacon の無いブラウザ、ページを閉じる瞬間など、送られない回がある。数字は実際より少なめに出る。
- 受け口は公開の URL なので、本番のオリジンを名乗る偽の送信を完全には防げない。値の形と範囲は確かめるが、「そういう回答が本当にあったか」までは分からない。
- 同じ人の連続プレイや自動の送信の偏りは、いまは取り除かない。

## 無料枠

- Analytics Engine（Workers Free）: 書き込みは1日10万データポイント、読み取りのクエリは1日1万回。いまは課金していないと公式に書かれている。Free で上限を超えたとき、書き込みが捨てられるのか、エラーになるのかは未確認。
- Workers Free: アカウント全体で1日10万リクエスト（0:00 UTC＝09:00 JST に戻る）。同じアカウントの既存の Worker と分け合う。超えた日は Error 1027 で、この計測も、同じアカウントのほかの Worker もその日は止まる。課金はされない。
- レート制限（60秒に300回、拠点ごとの概算）は Analytics Engine への書き込み量を抑えるだけで、弾いたリクエストも Worker の呼び出しに数える前提で考える（1日10万の保護にはならない）。

## 仮の値・未確認

仮の値（決まったら直す）:

- 1回の問題数の上限 `MAX_QUESTION` = 100（Worker の vars と、送信ヘルパーの定数）。

未確認（どちらでも動くように書いてある）:

- Free で Analytics Engine の書き込み上限を超えたときの挙動。
- `wrangler dev` での `writeDataPoint` の見え方: 2026-12-05 に wrangler 4.171.0 で試したところ、204 が返り、書き込みは画面にもログにも何も出なかった。書き込む中身はテストで確かめる。

確かめたこと:

- レート制限のバインディングは Free でも付いた（2026-12-05 20:45 JST のデプロイで拒否されなかった。`namespace_id` `"1201"`、60秒に300回）。将来拒否されたときの退避（`wrangler.jsonc` の `ratelimits` を消す。コードはバインディングが無くても動く）は `docs/workers.md` に残している。
- 初回のデプロイには、アカウントで Workers Analytics Engine を有効にしておくことが要った（有効にする前のアップロードは HTTP 403、エラーコード 10089 で拒否された）。
- 本番の書き込みが SQL API で見えるまでの遅れ: 2026-12-05 の確かめの1行は、送った直後は0件で、約2分後に見えた。
- レート制限（`wrangler dev`、wrangler 4.171.0、2026-12-05）: 同じ本文の POST を続けて送ると、約300回で 429 になる。350回を約3秒で送ると、手元では2回とも300回が 204・50回が 429、別の環境では297回が 204・53回が 429 だった。レート制限は拠点ごとの概算なので、何回目で 429 になるかは正確ではない。本番で拠点が分かれれば、合計で300回を超えて通ることもある前提で考える。

## 検査

`npm run check:workers`（`check:static` から呼ぶ）:

- `node --check` で `workers/quiz-events/src/index.js`・`src/schema.js`・`public/assets/quiz-events.js` の構文。
- `workers/quiz-events/test/schema.test.mjs`: 正しい本文が表どおりの行になること（`quiz_answered` は blob 5・double 2、`quiz_share_clicked` は double 1、`quiz_finished` は `double4` が `runId`）、規則外（別のイベント名、版の食い違い、許可外の識別子、`q` / `runId` / `score` などの範囲外・小数・文字列、知らない欄、そのイベントで使わない欄、整合の崩れ）を捨てること、行に IP・ブラウザの種類・国などが入る余地が無いこと。
- `workers/quiz-events/test/worker.test.mjs`: 受け口の応答（上の「受け口の動き」の表）を、作り物のバインディングで確かめる。`console` の `log`・`info`・`warn`・`debug`・`error` などを作り物に替え、204・403・400・413・429（ほかの 4xx も）では1回も呼ばないこと、500 の2つ（`E_NO_DATASET`・`E_WRITE`）とレート制限の例外（`E_RATELIMIT`）では固定のコードの `console.error` だけを出すことも確かめる。
- `tools/check-quiz-events-client.mjs`: 送信ヘルパーを `vm` で読み、本番ホスト以外で送らないこと、正しい本文を決まった送り先へ1回だけ送ること、重複除外、規則外で送らないこと、`finished` の条件（`runId` がある、同じ `runId` は1回、2026/2027シーズンのチーム相当では `difficulty` 無し、指定なしでは `mixed`、2026-12-06 からのヒント `proOnly` と年代を送れる）。クイズの設定の値（`career-quiz-core.js` の `MODES`・`TARGETS`）がすべて受け口の値の候補にあること。値の候補と上限（`MODES`・`AUDIENCES`・`RESULTS`・`DIFFICULTIES`・`SHARE_TARGETS`・`MAX_QUESTION`・`MAX_RUN_ID`・`QUIZ_PATTERN`）が受け口の `src/schema.js`（`MAX_QUESTION` は `wrangler.jsonc` の vars とも）と同じであることを、ヘルパーのソースから `var 名前 = 値;` の行を読んで比べる（ヘルパーの公開 API は増やさない）。

`tools/check-static-assets.mjs` は、`quiz-events.js` を読むページが `career-quiz.html` 以外に無いことを見ます。PR の CI は `wrangler` を入れません（入れるのは Worker のデプロイのワークフローだけ。`docs/workers.md`）。

### 手元での確かめ方（`wrangler dev`。デプロイではない）

```bash
cd workers/quiz-events && npm ci && npx wrangler dev
curl -i -X POST http://localhost:8787/ -H 'Origin: https://sangasanga.stars.ne.jp' -H 'Content-Type: text/plain' \
  --data '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":1,"result":"correct"}'    # 204
curl -i -X POST http://localhost:8787/ -H 'Origin: https://example.com' -H 'Content-Type: text/plain' --data '{}'   # 403
curl -i -X POST http://localhost:8787/ -H 'Origin: https://sangasanga.stars.ne.jp' -H 'Content-Type: text/plain' \
  --data '{"v":1,"event":"quiz_answered","quiz":"career-quiz","runId":1,"q":1,"result":"correct","uid":"abc"}'   # 400
curl -i -X POST http://localhost:8787/ -H 'Origin: https://sangasanga.stars.ne.jp' -H 'Content-Type: text/plain' \
  --data '{"v":1,"event":"quiz_answered","quiz":"career-quiz","q":1,"result":"correct"}'   # runId 無し。400
```

## 変えるときに触る場所

- 欄・値・列を変える: `workers/quiz-events/src/schema.js`、`public/assets/quiz-events.js`（同じ規則を書き直してある。値の候補と上限が揃っているかは `tools/check-quiz-events-client.mjs` が見る）、両方のテスト、この文書、`public/privacy.html`（記録する項目が変わるとき）。既にある列の意味は変えない。
- クイズの名前が決まった: 識別子を変えるなら `wrangler.jsonc` の `ALLOWED_QUIZZES` と呼び出し側。画面に出す名前はこの仕組みでは扱わない。
- 問題数の上限: `wrangler.jsonc` の `MAX_QUESTION` と `public/assets/quiz-events.js` の `MAX_QUESTION`。
- Worker の設定を変えても、main にマージしてデプロイのワークフローが通るまで本番は変わらない。マージすると出る（`docs/workers.md`）。

## 関連文書

- Worker の置き場所とデプロイ: `docs/workers.md`
- クイズの仕様: `docs/career-quiz.md`
- アクセス解析（Cloudflare Web Analytics。別系統）: `docs/site-index.md`「アクセス解析」
- プライバシーポリシー: `public/privacy.html`
