> [!NOTE]
> この文書はお問い合わせ（Google フォームへのリンク）とクイズの計測（Worker＋Analytics Engine）の計画です。PR1 は #434、PR2 は #436 でマージ済みです。Worker のデプロイは 2026-12-06 から GitHub Actions に変わりました。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/site-index.md`「お問い合わせとプライバシーポリシー」、`docs/quiz-events.md`、`docs/workers.md`
> 移動元: `/workspace/sanga/instructions/contact-and-quiz-events-plan.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11
> 文中の `contact-google-form-link.md`（PR1）と `quiz-events-worker.md`（PR2）の指示書は、中身が現行文書と重なるのでアーカイブに入れていません。

# 計画: お問い合わせ（Google フォームへのリンク）とクイズ計測（Worker＋Analytics Engine）

作成: 2026-12-01（Asia/Tokyo）、Cubo
最新の決定: Kou（2026-12-01 15:45 JST、Nova 経由）
- スターサーバーは**フリープラン**。
- お問い合わせは **A 案**: Google フォームを、埋め込まずにふつうのリンクで、TOOLBOX トップ（ABOUT とフッター）から開く。
- **`sanga-contact` Worker（Turnstile・メール送信）は中止。作らない。** `contact-form-worker.md` は使わない（記録として残すだけ）。
- 計測は予定どおり (a) 案: `sanga-quiz-events` Worker ＋ Workers Analytics Engine（`quiz-events-worker.md`、PR2）。
それまでの決定: 15:25 JST に B 案（自前フォーム → Worker）としていたものを、上のとおり変更。
前提の調査: `/workspace/sanga/research/career-quiz-form-analytics.md`、`/workspace/sanga/research/starserver-form.md`
実装: Claude Code / Codex。Cubo は各PRを監査する。マージ・デプロイは Kou の OK の後。

---

## 1. PR の順番と依存

| 順 | PR | 中身 | 依存 | 指示書 |
| --- | --- | --- | --- | --- |
| 1 | お問い合わせのリンクとプライバシーポリシー | `tools/site-links.json`（フォームの URL を1か所に）、`build-seo.mjs` で `href` を生成・検査、`index.html` の ABOUT とフッターのリンク、`public/privacy.html`（今動いているものだけ）、`PAGES`・sitemap・`?v=`、静的検査（Google のスクリプト・埋め込みが無いこと）、docs | Kou がフォームを作って短縮 URL を渡す（無くても下書きは出せる。URL が空のあいだは `check:seo` がわざと落ちる） | `contact-google-form-link.md` |
| 2 | クイズ計測 | `workers/quiz-events/`、`public/assets/quiz-events.js`（どのページからもまだ読まない）、privacy.html に計測の節（「クイズのページを公開したときから」＋「準備中」の一文）、docs | PR1 のマージ後（privacy.html を引き継ぐため） | `quiz-events-worker.md`（中身は変えない。下の §2 の読み替えだけ） |
| 3 | クイズ本体（後日） | `public/career-quiz.html` が `quiz-events.js` を読む。お問い合わせ（Google フォーム）へのリンク。privacy の「準備中」の一文を消す | PR2 | 未作成 |

- どの PR でも `.github/workflows/deploy-production.yml` は変えない。FTP は `./public/` だけを上げるので、`workers/` は本番サーバーへ行かない。
- Worker（PR2）は Kou が自分の PC から `wrangler deploy` で出す。GitHub Actions からは出さない。
- privacy.html には、**その PR が本番に出た時点で動いているものだけ**を書く。PR1 には計測を書かない。

## 2. PR2（`quiz-events-worker.md`）の読み替え

問い合わせ Worker が無くなったので、PR1 で作るはずだったものを PR2 で作る。計測の中身は変えない。

- `package.json` の `check:workers` は PR1 では作られない → **PR2 で新しく作る**（中身は quiz-events の分だけ）。
- `docs/workers.md` は PR1 では作られない → **PR2 で新しく作る**（`sanga-quiz-events` の節だけ）。
- 「1日10万リクエストを問い合わせ Worker と共有」の記述 → 今は**計測 Worker だけ**。ただしアカウント全体の上限なので、同じアカウントにほかの Worker があれば共有する（あるかは**未確認**）。
- `.gitignore` に `.dev.vars*` / `.env*` を足す作業も PR2 で行う（PR1 では Worker を作らないため）。

（`quiz-events-worker.md` の冒頭にも同じ注記を1段落だけ足した。）

## 3. 関連ファイル

- `/workspace/sanga/instructions/contact-google-form-link.md` — PR1 の指示書
- `/workspace/sanga/instructions/quiz-events-worker.md` — PR2 の指示書
- `/workspace/sanga/instructions/privacy-draft.md` — privacy.html の文面案（PR1 で使い、PR2 で計測の節を足す）
- `/workspace/sanga/instructions/kou-google-form-setup.md` — Kou のフォーム作成手順
- `/workspace/sanga/instructions/kou-todo-contact-and-events.md` — Kou の作業の一覧
- `/workspace/sanga/instructions/contact-form-worker.md` — **中止**（使わない）
