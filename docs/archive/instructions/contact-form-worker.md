> [!NOTE]
> この文書は**中止した案**（自前のフォーム → Cloudflare Worker＋Turnstile → メール通知）の指示書です。2026-12-01 に運営者が中止し、実装していません。自前のフォームに切り替えるときの検討材料として残します。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/site-index.md`「お問い合わせとプライバシーポリシー」
> 移動元: `/workspace/sanga/instructions/contact-form-worker.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11
> 伏せ字: 運営者がこのサイトとは別に持つドメインの名前を「［伏せ字: 運営者の別サイトのドメイン］」にしました。

# 指示書: 問い合わせフォーム（自前ページ → Cloudflare Worker＋Turnstile → 運営者へメール）とプライバシーポリシー（koteikara/Sanga）

> **中止（2026-12-01 15:45 JST、Kou）:** この指示書は使わない。お問い合わせは Google フォームへのリンクになった（`contact-google-form-link.md`）。記録として残しているだけ。

作成: 2026-12-01（Asia/Tokyo）、Cubo
承認: Kou「問い合わせは B 案（自前フォーム → Worker（workers.dev）＋Turnstile → メール通知）」（2026-12-01 15:25 JST、Nova 経由）
実装: Claude Code / Codex。Cubo は後で監査する。
全体の計画: `/workspace/sanga/instructions/contact-and-quiz-events-plan.md`（この指示書は PR1）

---

## 0. 守ること

- **マージ・Ready 化・デプロイはしない。** PR は下書きで出す。`wrangler deploy` / `wrangler secret put` / `deploy-production.yml` の起動もしない（Kou が行う）。
- **トークン・秘密鍵・メールアドレスを表示しない・コミットしない。** リポジトリは公開（github.com/koteikara/Sanga は未ログインで見える）。受信アドレス・送信元アドレス・Turnstile の秘密鍵は Worker secret にだけ置く。`.dev.vars*` / `.env*` はコミットしない（`.gitignore` に足す）。
- **`.github/workflows/deploy-production.yml` を変えない。** Worker のコードは `public/` の外（`workers/contact/`）に置く。FTP は `./public/` だけを上げる。
- **公開ページに新しい第三者を足さない。** 例外は Turnstile の `https://challenges.cloudflare.com/turnstile/v0/api.js` を **`contact.html` でだけ、本番ホストでだけ** 読むこと。ほかのページ・GitHub Pages の確認環境では読まない。
- **問い合わせ内容を保存しない。** KV / D1 / R2 / Analytics Engine に書かない。**本文・名前・メールアドレス・IP をログに出さない**（`console.log` しない。エラーは種類のコードだけ）。
- **送信者への自動返信はしない。**
- **コードを変えたら、同じPRでドキュメントも直す**（§3-6）。
- 実在の運営者名は書かない。運営者表記は「Tesaguri」。
- PR タイトル・本文・報告は日本語（AGENTS.md）。

---

## 1. ゴール

1. 本番 `https://sangasanga.stars.ne.jp/contact.html` から、問い合わせ（「一般」か「クイズの削除・訂正の依頼」）を送ると、運営者の受信アドレスにプレーンテキストのメールが1通届く。
2. 送れるのは本番のページからだけ。Turnstile をサーバー側で検証し、通らなければ送らない。
3. トップ（`index.html`）の ABOUT とフッターから「お問い合わせ」「プライバシーポリシー」へ行ける。今後のクイズページからも `contact.html` へリンクできる（クイズは後日。この PR では作らない）。
4. `public/privacy.html` が、実際に集める情報だけを書いている（文面は `/workspace/sanga/instructions/privacy-draft.md` の「PR1 で入れる」節）。
5. `npm run check:static` が通る。CI のワークフローファイルは変えない。

---

## 2. 前提として分かっていること（Cubo 調査、main = faf7117、公式ドキュメントは 2026-12-01 に確認）

### サイト側
- 本番は静的サイト（スターレンタルサーバー、FTP）。`public/assets/analytics.js` は本番ホストのときだけ Cloudflare Web Analytics を読む。この「本番ホストのときだけ動く」形に合わせる。
- 公開ページは `tools/build-seo.mjs` の `PAGES` 表で管理（OGP・canonical・sitemap）。ページを足したら `PAGES` に足して `npm run generate:seo`（`docs/site-index.md`）。
- 入口のカードは `tools.json` から作る。**問い合わせ・プライバシーはツールではないのでカードにしない。** ABOUT とフッターにリンクを置く。
- `tools/check-static-assets.mjs` の `checkHtmlReferences()` でページの必須参照を確かめている。`docs/dom-inventory.md` は `tools/generate-dom-inventory.mjs` が生成する（JS で DOM を引くなら再生成）。
- 今の外部への通信: Cloudflare Web Analytics（全ページ、本番のみ）、A8.net の計測ピクセル（`www*.a8.net/0.gif`、アウェイ遠征ガイドとホーム観戦ガイド）、楽天トラベルの画像（`img.travel.rakuten.co.jp`・`trvimg.r10s.jp`、同じページ）。リンク先は別（X、楽天トラベル `hb.afl.rakuten.co.jp`、`px.a8.net` 経由の提携先）。

### Cloudflare 側（公式）
- **メール送信:** Email Service の `send_email` バインディング。**送信元ドメインは Cloudflare DNS 上のドメインであること**（"You must be using Cloudflare DNS to use Email Service" https://developers.cloudflare.com/email-service/get-started/send-emails/ ）。`sangasanga.stars.ne.jp` は使えないので、Kou の［伏せ字: 運営者の別サイトのドメイン］ を Email Sending に onboard する（どちらかは Kou が決める）。
  - Workers Free では **認証済みの宛先アドレス（verified destination address）にだけ送れる**。その送信は無料で、日次上限にも数えない（https://developers.cloudflare.com/email-service/configuration/destination-addresses/ 、https://developers.cloudflare.com/email-service/platform/pricing/ ）。宛先は Kou がダッシュボードの Email Routing > Destination Addresses で追加し、届いた確認メールで認証する。
  - onboard すると `cf-bounce.<domain>` に MX・SPF・DKIM、`_dmarc.<domain>` に DMARC（`p=reject`、既存の DMARC があれば変えない）が足される（https://developers.cloudflare.com/email-service/configuration/domains/ ）。
  - Email Sending は Beta 表記（https://developers.cloudflare.com/email-service/ ）。
  - バインディングは `destination_address` / `allowed_destination_addresses` / `allowed_sender_addresses` で絞れる（https://developers.cloudflare.com/email-service/configuration/send-bindings/ ）。**ただし設定ファイルに書くとアドレスが公開リポジトリに出る**ので、この PR では絞り込み属性を使わず、宛先・送信元は secret から読む。Free プランでは未認証の宛先へは送れない（`E_RECIPIENT_PLAN_RESTRICTED`）ので、宛先の取り違えは起きにくい。
  - API: `env.EMAIL.send({ to, from, subject, text, replyTo? })`。エラーは `e.code`（`E_SENDER_DOMAIN_NOT_AVAILABLE`、`E_RECIPIENT_NOT_ALLOWED`、`E_RECIPIENT_PLAN_RESTRICTED`、`E_RATE_LIMIT_EXCEEDED` など）（https://developers.cloudflare.com/email-service/api/send-emails/workers-api/ ）。
  - 手元の `wrangler dev` で本当に送るには `"remote": true` が要る（get-started の例）。リモートなしの手元シミュレーションは送らない（workers-api の「Local development」）。
- **Turnstile:** サーバー側検証は必須。`POST https://challenges.cloudflare.com/turnstile/v0/siteverify` に `secret` と `response`（`remoteip` は任意）。トークンは5分で失効、1回限り。応答の `hostname`・`action` も照合できる（https://developers.cloudflare.com/turnstile/get-started/server-side-validation/ ）。ウィジェットのホスト名は FQDN で登録し、登録したホストの下位も許可される（https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/ ）。Free はウィジェット20個・チャレンジ無制限（https://developers.cloudflare.com/turnstile/plans/ ）。テスト用キー: サイトキー `1x00000000000000000000AA`（常に通る）/ `2x00000000000000000000AB`（常に失敗）、秘密鍵 `1x0000000000000000000000000000000AA`（常に通る）/ `2x0000000000000000000000000000000AA`（常に失敗）/ `3x0000000000000000000000000000000AA`（使用済み）（https://developers.cloudflare.com/turnstile/troubleshooting/testing/ ）。明示描画は `api.js?render=explicit` と `turnstile.render()`（https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/ ）。**Turnstile は JavaScript が必須。**
- **レート制限:** Rate Limiting バインディング（`ratelimits`、`simple.limit`、`simple.period` は 10 か 60 秒、Wrangler 4.36.0 以上）。カウントは**拠点ごとの概算**で、厳密ではない。キーに IP を使うのは非推奨と公式に書かれている（https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ ）。**Workers Free で使えるかはページに書かれておらず未確認。**
- **Workers Free:** 1日10万リクエスト（アカウント全体、0:00 UTC に戻る、超えると Error 1027）、CPU 10ms/回、サブリクエスト 50/回（https://developers.cloudflare.com/workers/platform/limits/ ）。workers.dev は「個人・趣味のプロジェクト向け」（https://developers.cloudflare.com/workers/configuration/routing/workers-dev/ ）。
- **ログ:** 新しい Worker は Workers Logs が既定で有効。呼び出しごとの invocation log にリクエスト・レスポンスのメタデータが入る。`observability.logs.invocation_logs = false` で止められる。Free は 1日20万件・保持3日（https://developers.cloudflare.com/workers/observability/logs/workers-logs/ ）。invocation log に IP やヘッダーが入るかは**未確認**なので止める。
- **Secret:** `wrangler secret put <KEY>`（実行すると新しい版がすぐデプロイされる）。手元は `.dev.vars` か `.env`（どちらか一方。コミットしない）（https://developers.cloudflare.com/workers/configuration/secrets/ ）。
- Wrangler の最新は 4.169.1（2026-12-01 に npm で確認）。

---

## 3. 仕様

### 3-1. ファイル構成

```
workers/
  README.md                 # 2つの Worker の共通ルール（このPRで作る。PR2で追記）
  contact/
    package.json            # devDependencies: wrangler（^4.169 程度に固定）。dependencies は持たない
    package-lock.json
    wrangler.jsonc
    .gitignore              # .dev.vars* .env* node_modules/ .wrangler/
    .dev.vars.example       # キー名とテスト用の値だけ（本物の値は書かない）
    src/index.js            # fetch ハンドラ
    src/validate.js         # 入力検証（純粋関数。Node から import できる）
    src/mail.js             # メール本文の組み立て（純粋関数）
    test/validate.test.mjs  # node:test。npm 依存なしで root から回せる
public/
  contact.html
  privacy.html
  assets/contact.js
  assets/contact.css        # 既存の topbar.css / index.css を流用できるなら作らなくてよい
docs/
  workers.md                # 新規: Worker の置き場所・デプロイ・secret・ログの方針
```

- Worker のコードは**素の JavaScript（ES Modules）、npm の実行時依存なし。** ルートの `npm run check:static` から `node --check` と `node --test` で確かめられる形にする（CI は `npm ci` 後に `check:static` を回すだけなので、`workers/contact/node_modules` は無い前提）。
- ルート `.gitignore` にも `workers/*/.dev.vars*`、`workers/*/.env*`、`workers/*/.wrangler/`、`workers/*/node_modules/` を足す。

### 3-2. `workers/contact/wrangler.jsonc`

```jsonc
{
  "name": "sanga-contact",
  "main": "src/index.js",
  "compatibility_date": "<実装した日>",
  "workers_dev": true,
  "observability": {
    "enabled": true,
    "logs": { "invocation_logs": false }
  },
  "send_email": [ { "name": "EMAIL" } ],
  "ratelimits": [
    { "name": "CONTACT_LIMIT", "namespace_id": "1101", "simple": { "limit": 5, "period": 60 } }
  ],
  "vars": {
    "ALLOWED_ORIGIN": "https://sangasanga.stars.ne.jp",
    "TURNSTILE_HOSTNAME": "sangasanga.stars.ne.jp",
    "TURNSTILE_ACTION": "contact"
  }
  // secrets（値はここに書かない）: TURNSTILE_SECRET, CONTACT_TO, CONTACT_FROM
}
```

- `secrets` 設定プロパティで必須の secret 名を宣言できるなら宣言する（https://developers.cloudflare.com/workers/configuration/secrets/ の「secrets configuration property」）。使えない版なら README に書く。
- `ratelimits` が Free で拒否された場合（デプロイ時に Kou が気づく）は、この設定を外しても動くようにコードを書く（`env.CONTACT_LIMIT` が無ければ制限なしで進む）。PR 本文に「Free で使えるかは未確認」と書く。
- GitHub Pages の確認環境（`https://koteikara.github.io`）は**許可しない。** 理由: 本物のメールが飛ぶ経路を増やす必要がなく、確認は手元の `wrangler dev`＋テスト用キーでできる。

### 3-3. Worker の動き（`src/index.js`）

1. パスは `/` だけ。ほかは 404。
2. `OPTIONS`: `Origin` が `ALLOWED_ORIGIN` と完全一致なら 204（`Access-Control-Allow-Origin: <origin>`、`Access-Control-Allow-Methods: POST`、`Access-Control-Allow-Headers: Content-Type`、`Access-Control-Max-Age: 600`、`Vary: Origin`）。違えば 403。
3. `POST` 以外は 405（`Allow: POST, OPTIONS`）。
4. `Origin` が `ALLOWED_ORIGIN` と完全一致しなければ 403（CORS はブラウザ側の制限なので、サーバーでも必ず弾く）。
5. `Content-Type` は `application/x-www-form-urlencoded` だけ受ける（ページは `URLSearchParams` で送る。単純リクエストなのでプリフライトが要らない）。ほかは 415。
6. 本文は 16 KB まで（`Content-Length` と実際に読んだ長さの両方）。超えたら 413。
7. レート制限: `env.CONTACT_LIMIT?.limit({ key: "contact" })`。**キーは固定文字列**（IP を使わない）。`success:false` なら 429。
8. 入力検証（`validate.js`、§3-4）。失敗は 400 と `{"ok":false,"error":"validation","fields":["message"]}`（どの欄か、だけ。入力値は返さない）。
9. ハニーポット欄 `website` が空でなければ、**送らずに** 200 `{"ok":true}` を返す（ボットに見破られないため）。
10. Turnstile 検証: `fetch(siteverify, {method:"POST", body: URLSearchParams{secret, response}})`。`remoteip` は送らない（Cloudflare に IP を余分に渡さない）。`success===true` かつ `hostname===TURNSTILE_HOSTNAME` かつ `action===TURNSTILE_ACTION`（本番は `contact`）のときだけ通す。失敗は 403 `{"ok":false,"error":"turnstile"}`。siteverify 自体の失敗は 502。
11. メール送信（`mail.js` で組み立て、§3-5）。`env.EMAIL.send(...)` が投げたら `console.error("send_failed", e.code)` だけ出して 502 `{"ok":false,"error":"send_failed"}`。
12. 成功は 200 `{"ok":true}`。
13. すべての応答に `Access-Control-Allow-Origin`（許可オリジンのとき）、`Vary: Origin`、`Cache-Control: no-store`、`Content-Type: application/json; charset=utf-8`、`X-Content-Type-Options: nosniff`。
14. `console.log` を書かない。`console.error` は固定のコード文字列と `e.code` だけ。

### 3-4. 入力欄と検証（`validate.js`）

| 名前 | 必須 | 制限 | 備考 |
| --- | --- | --- | --- |
| `category` | 必須 | `general` / `quiz_correction` のどちらか | 画面の表示は「一般のお問い合わせ」「クイズの削除・訂正の依頼」 |
| `target` | `quiz_correction` のとき必須、`general` では空であること | 1〜200文字 | 「対象の選手名・問題など」 |
| `message` | 必須 | 10〜2000文字 | |
| `name` | 任意 | 0〜50文字 | 「お名前（ニックネーム可）」 |
| `email` | 任意 | 0〜254文字。入れたら `^[^\s@]+@[^\s@]+\.[^\s@]+$` 程度の形式チェック | 「返信が必要な場合のみ」 |
| `website` | 空であること | — | ハニーポット。画面では見えないようにする（`display:none` ではなく画面外へ。`tabindex="-1"`、`autocomplete="off"`、`aria-hidden="true"` のラベル） |
| `cf-turnstile-response` | 必須 | 1〜2048文字 | Turnstile が入れる |

- **上の表にない欄が来たら 400。** 同じ名前が2回来ても 400。
- 文字数は前後の空白を落としてから、コードポイント単位（`[...s].length`）で数える。
- 改行は `\n` にそろえる。`\n` と `\t` 以外の制御文字（U+0000–U+001F、U+007F）は 400。
- `name`・`email`・`target` に改行が入っていたら 400（ヘッダーに入らない値でも、本文の見出し行が崩れないように）。

### 3-5. メールの中身（`mail.js`）

- `from`: `env.CONTACT_FROM`（例: `contact@<onboard したドメイン>`。値は secret）
- `to`: `env.CONTACT_TO`（Kou が認証した宛先。値は secret）
- `subject`: 固定文。`[SANGA TOOLBOX] お問い合わせ（一般）` / `[SANGA TOOLBOX] クイズの削除・訂正の依頼`。**利用者の入力を件名に入れない。**
- `text` のみ（HTML なし）:
  ```
  種類: クイズの削除・訂正の依頼
  対象: （target）
  お名前: （name、空なら「（なし）」）
  返信先: （email、空なら「（なし）」）
  受付: 2026-12-01 15:30 JST
  ----
  （message）
  ----
  このメールは https://sangasanga.stars.ne.jp/contact.html から送られました。サイト側には保存していません。
  ```
- `replyTo`: `email` が形式チェックを通ったときだけ付ける（Kou が手で返信しやすくするため。自動返信はしない）。
- 受付時刻は Worker で `Asia/Tokyo` に直して書く（`Intl.DateTimeFormat`）。

### 3-6. ページ（`public/contact.html`・`public/assets/contact.js`・`public/privacy.html`）

- `contact.html`: 既存ページと同じ topbar・フッター・`analytics.js` を使う。説明文（「非公式のファンサイトです。公式へのお問い合わせはここではできません」「クイズの選手情報の削除・訂正は種類で『クイズの削除・訂正の依頼』を選んでください」「送った内容はメールで運営者に届き、このサイトには保存しません。詳しくはプライバシーポリシー」）。
- フォームは `<form id="contact-form" novalidate>`、`action` は付けない。送信ボタンは**最初は `disabled`**。
- `<noscript>`: 「このフォームは JavaScript を使います（迷惑投稿を防ぐ確認のため）。JavaScript を有効にしてください。」。JS なしで壊れた送信が起きないこと。
- `contact.js`:
  - 先頭に `ENDPOINT = ""` と `SITEKEY = ""`（どちらも公開値。秘密ではない）と `HOST = "sangasanga.stars.ne.jp"`。`analytics.js` と同じ考え方で、**`location.hostname !== HOST` か、ENDPOINT / SITEKEY が空なら Turnstile を読まず**、フォームの上に「確認環境では送信できません」と出してボタンを無効のままにする。
  - 本番では `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` を `<script async defer>` で足し、`turnstile.render("#turnstile", { sitekey: SITEKEY, action: "contact", callback, "expired-callback", "error-callback" })`。トークンが取れたらボタンを有効に。
  - 送信は `fetch(ENDPOINT, { method: "POST", body: new URLSearchParams(new FormData(form)), credentials: "omit", mode: "cors" })`。
  - 送信前に画面でも §3-4 の文字数を確かめ、欄の下に日本語でエラーを出す（`aria-describedby`、`aria-invalid`）。
  - 結果表示は `role="status"`（成功）/ `role="alert"`（失敗）の領域に:
    - 成功: 「送信しました。返信が必要な場合は、入力されたアドレスへ運営者から連絡することがあります。」フォームを空にしてボタンを無効化。
    - `validation`: 該当欄を示す。
    - `turnstile`: 「確認が完了しませんでした。もう一度お試しください。」`turnstile.reset()`。
    - 429: 「混み合っています。少し時間をおいてお試しください。」
    - `send_failed`・通信失敗: 「送信できませんでした。時間をおいてもう一度お試しください。」
  - 入力内容を `localStorage` 等に保存しない。`console.log` しない。
- `privacy.html`: `/workspace/sanga/instructions/privacy-draft.md` の「PR1 で入れる」節をそのまま HTML にする（見出し・段落・表）。最終更新日は実装した日ではなく、**Kou が OK した日**を入れる欄として `<!-- 最終更新日: Kou の OK 後に入れる -->` を残し、PR 本文で Kou に聞く。
- `index.html`:
  - ABOUT の「Cookie を使わないアクセス解析（Cloudflare Web Analytics）を使っています。」の後ろに「詳しくは<a href="privacy.html">プライバシーポリシー</a>」。
  - ABOUT の最後に「<a href="contact.html">お問い合わせ</a>」。
  - フッターに「お問い合わせ」「プライバシーポリシー」のリンク。
  - `tools.json` とカードは変えない。
- `tools/build-seo.mjs` の `PAGES` に `contact.html`・`privacy.html` を足す（`ogp: "ogp.jpg"`、`alt: COMMON_ALT`、`priority: "0.2"`）。`npm run generate:seo`。
- `tools/check-static-assets.mjs`:
  - `checkHtmlReferences("contact.html", ["assets/contact.js", "assets/analytics.js"])`、`checkHtmlReferences("privacy.html", ["assets/analytics.js"])`。
  - 新しい検査: `public/` 配下の HTML で `challenges.cloudflare.com` を参照してよいのは `assets/contact.js` だけ（HTML に直接書かない）。
  - 新しい検査: `public/` に `wrangler.*`・`.dev.vars*`・`.env*` が無い。
- `npm run fix:asset-versions`（版数）、必要なら `node tools/generate-dom-inventory.mjs`。

### 3-7. 公開値を入れる追い込み（同じ PR、Kou のデプロイ後）

Kou が Worker を出したら、workers.dev の URL（`https://sanga-contact.<アカウントのサブドメイン>.workers.dev/`）と Turnstile のサイトキーを受け取り、`contact.js` の `ENDPOINT` / `SITEKEY` に入れて `npm run fix:asset-versions`。**どちらも公開値**で、ページに出るもの（analytics.js のトークンと同じ扱い）。秘密鍵は受け取らない・扱わない。

### 3-8. ルートの検査に足す

`package.json`:
```
"check:workers": "node --check workers/contact/src/index.js && node --check workers/contact/src/validate.js && node --check workers/contact/src/mail.js && node --test workers/contact/test/"
```
を作り、`check:static` の最後に `&& npm run check:workers` を足す。`.github/workflows/*.yml` は変えない。

`workers/contact/test/validate.test.mjs` に最低限:
1. 正常（general、全欄）→ 通る。正常（quiz_correction、target あり、name/email 空）→ 通る。
2. message が9文字 / 2001文字 → 落ちる。name 51文字 → 落ちる。email 形式違い → 落ちる。
3. category が別の値 → 落ちる。quiz_correction で target 空 → 落ちる。general で target あり → 落ちる。
4. 知らない欄 `foo` → 落ちる。同じ欄が2回 → 落ちる。制御文字 → 落ちる。name に改行 → 落ちる。
5. `website` に値 → 「ハニーポット」と判定される（送らない）。
6. `mail.js`: 件名に入力値が入らない。本文に Turnstile トークンが入らない。JST の時刻表記。replyTo は email が正しいときだけ。

### 3-9. ドキュメント（同じ PR）

- `docs/workers.md`（新規）: Worker を `public/` の外に置く理由、FTP の対象外、Kou が手元で `wrangler deploy` する手順、secret の名前（値は書かない）、ログ方針（invocation log 無効・本文を出さない）、Free の上限（アカウント全体 1日10万、Error 1027）、Turnstile のテスト用キー、メール送信の前提（onboard したドメイン、認証済み宛先、DMARC が足されること）。
- `docs/deploy-policy.md`: 「アップロードしてはいけないもの」に `workers/` を足し、「Workers は deploy-production.yml ではなく docs/workers.md の手順で出す」と1節。**サイトより先に Worker を出す**順番も。
- `docs/site-index.md`: `PAGES` が11ページになったこと、問い合わせページ・プライバシーページの節、アクセス解析の節に「ABOUT から privacy.html へリンク」。
- `PROJECT_CONTEXT.md`: 外部サービスの表に「Cloudflare Workers（workers.dev）」「Cloudflare Turnstile（問い合わせページのみ）」「Cloudflare Email Service（Beta、運営者宛ての通知だけ）」の行。
- `AGENTS.md`: 構成やページ一覧を挙げている箇所があれば `contact.html`・`privacy.html`・`workers/` を足す。
- `docs/source-and-license.md`: 変更不要の見込み（新しい出典データを持たない）。変えないなら PR 本文に「確認したが変更なし」と書く。

---

## 4. 確認の仕方（PR本文に結果を貼る）

```bash
npm ci
npm run check:static          # check:workers を含む
git diff --check
git status --short            # .dev.vars や .wrangler が出ていないこと
grep -rn "@" workers/contact/wrangler.jsonc || true   # メールアドレスが無いこと（期待: 何も出ない）
```

手元（Worker、テスト用キー。本物のメールは飛ばない）:
```bash
cd workers/contact
npm ci
printf 'TURNSTILE_SECRET=1x0000000000000000000000000000000AA\nCONTACT_TO=to@example.invalid\nCONTACT_FROM=from@example.invalid\n' > .dev.vars
npx wrangler dev        # send_email はリモートなしなので実送信しない
# 別の端末で:
curl -i -X POST http://localhost:8787/ -H 'Origin: https://sangasanga.stars.ne.jp' \
  -H 'Content-Type: application/x-www-form-urlencoded' \
  --data 'category=general&message=テストのお問い合わせです&cf-turnstile-response=XXXX.DUMMY.TOKEN.XXXX'
# 期待: テスト用秘密鍵では hostname が example.com・action なしで返るので、照合で 403 {"ok":false,"error":"turnstile"} になる（それで正しい）
curl -i -X POST http://localhost:8787/ -H 'Origin: https://example.com' ...   # 期待: 403
curl -i http://localhost:8787/                                                # 期待: 405
# website=bot を足す → 200 だがメール送信が呼ばれない（ログやモックで確かめる）
# 知らない欄・長すぎる本文・JSON の Content-Type → 400 / 413 / 415
rm .dev.vars
```
- 公式: テスト用秘密鍵で成功すると `hostname` は常に `example.com`、`action` は返らない。hostname・action の照合は本物のキーで確かめるように、とある（https://developers.cloudflare.com/turnstile/troubleshooting/testing/ の「Dummy token behavior」）。テスト用サイトキーのトークンは `XXXX.DUMMY.TOKEN.XXXX`。
- だから手元の通し確認は、`.dev.vars` で `TURNSTILE_HOSTNAME=example.com` と `TURNSTILE_ACTION=`（空 = action を照合しない）を上書きできるようにして行う。**本番の `vars` は `sangasanga.stars.ne.jp` と `contact` のまま**で、`TURNSTILE_ACTION` が空でも本番では照合を外さないこと（`ALLOWED_ORIGIN` が本番のときは action 照合を必須にする、など）。どう実装したか PR 本文に書く。
- 照合そのもの（hostname 違い・action 違い・success:false）は、siteverify の応答を差し替えた単体テストで確かめる。

画面（GitHub Pages の確認環境）:
- `contact.html` が開き、「確認環境では送信できません」が出て、ボタンが無効。**ネットワークに `challenges.cloudflare.com` への通信が無い。**
- JS 無効で `<noscript>` の案内が出る。
- `index.html` の ABOUT・フッターから2ページへ行ける。`privacy.html` の文面が privacy-draft.md の PR1 節と一致。
- 320px 幅で崩れない。キーボードだけで入力・送信ボタンまで行ける。

本番（Kou がデプロイした後、Cubo が確かめる。実装者はやらない）:
- `contact.html` で Turnstile が出て、実際に1通送ると Kou に届く。件名・本文・受付時刻（JST）。
- 開発者ツールで、`contact.html` 以外のページから `challenges.cloudflare.com` へ通信が無い。
- Cloudflare の Workers Logs に本文・アドレスが出ていない。

---

## 5. やらないこと

- マージ・Ready 化・本番デプロイ・`wrangler deploy`・`wrangler secret put`・ワークフロー起動。
- `.github/workflows/*.yml` の変更。
- 問い合わせ内容の保存（KV / D1 / R2 / Analytics Engine / ログ）。
- 送信者への自動返信・確認メール。
- GitHub Pages の確認環境からの送信を許可すること。
- reCAPTCHA など Turnstile 以外のボット対策、Google フォーム等の外部フォーム。
- クイズページ（`career-quiz`）の作成、クイズ計測（PR2）。
- 実名・メールアドレス・秘密鍵のコミット。
- 送信元・宛先をバインディングの `destination_address` 等で設定ファイルに書くこと（公開リポジトリに出るため）。

---

## 6. 決まっていること / まだ決まっていないこと

決まっている（Kou、2026-12-01 15:25 JST）:
- 自前フォーム＋Worker（workers.dev）＋Turnstile＋メール通知。トップからリンクし、今後のクイズページからもリンクする。
- 運営者表記は「Tesaguri」。

Kou が決める（PR 本文で聞く。実装はどちらでも動くように）:
- 送信元に使うドメイン（［伏せ字: 運営者の別サイトのドメイン］）と送信元アドレス。
- 受信アドレス（返信すると相手に見えるので、サイト運用用のアドレスを推奨）。
- privacy.html の最終更新日と文面の OK。
