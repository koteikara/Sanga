> [!NOTE]
> この文書は Career Path SANGA（当時の仮称「キャリアサンガ」）Q1〜Q3 の指示書です。Q1 は #433、Q2 は #432、Q3 は #438 でマージ済みで、その後 2026-12-06 の #439〜#467 で設定・データ・見た目の多くが置き換わりました。Q4（偏差値の統計ファイル）は未着手です。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/career-quiz.md`、`docs/quiz-events.md`、`docs/design/career-sanga-DESIGN.md`
> 移動元: `/workspace/sanga/instructions/career-sanga-quiz.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# 指示書: キャリアサンガ（仮称）クイズを SANGA TOOLBOX に実装する（koteikara/Sanga）

作成: 2026-12-05（Asia/Tokyo）、Cubo。12:17 / 13:08 / 14:35 / 20:57 / 21:00 JST の決定と、#437 マージ後（21:17 JST）の現状を反映して更新
依頼・承認: Kou（2026-12-05 12:02 JST に仕様を承認。12:17 JST に確認事項へ回答。Nova 経由。13:08 JST に見た目の方向 B「スカウティングファイル」を選択。14:35 JST にシェア文・計測の欄を承認。20:57 JST に難易度の表示名を「やさしい」にすると決定。21:00 JST にクイズのページ地をいまの入口と同じ背景にすると決定。同日 #437 のマージのみを依頼（サイトの本番デプロイはしない）。21:17 JST にマージ済み）
実装: Claude Code。Cubo はリポジトリのコードを書かない。上がってきた差分・PR・画面を監査し、指示書と DESIGN.md の原稿を作業場所で管理する。
正本の仕様: `/workspace/nova/career-sanga-quiz-spec.md`（Nova 作成。14:35 の決定は仕様 §2 のシェア文、§7、§7.1 に反映済み）。**この指示書と食い違ったら仕様が正**。食い違いを見つけたら PR 本文に書いて止まる。ただし仕様 §5「生成」の入力リストはまだ `career-list-297.csv`（と必要なら `work-297.csv`）だけで、`proWikiOnly` の定義は `pro-clubs.csv` を必須にしている。**生成の入力は `pro-clubs.csv` も必須**とする（この指示書 §5.1）
データ: `/workspace/nova/career-sanga-data/career-list-297.csv`（utf-8-sig、297 行、19 列）。ルールは同じ場所の `README.md`
リポジトリ: `koteikara/Sanga`。作業開始時に `git fetch` し、最新の `main` から分岐する。Q3 の起点は **`438ed206bcbf8af48f284105b231aeaadd8986b3`**（#437 のマージ、2026-12-05 21:17 JST / Asia/Tokyo）。サイトの本番デプロイは、この時点ではまだしていない（公開中の `career-quiz.json` / `career-quiz-core.js` は #437 前のまま。どのページもまだ読まない）。

**この指示は実装用です。** 下書き PR まで作ってよい。マージ・Ready 化・本番デプロイは Kou の OK のあとで、実装者はしない。

---

## 0. 守ること（全 PR 共通）

- **マージしない。Ready にしない。デプロイしない。** PR は必ず Draft。`deploy-production.yml` を起動しない（`confirm=DEPLOY` もしない）。`wrangler deploy` もしない。
  - 注意: `public/` に置いたファイルは、次の本番デプロイで FTP に上がる（`./public/` 丸ごと）。この指示の成果物は **入口（`tools.json`）にも sitemap にもつなげない**ので、URL を直に知らない人には見えないが、公開されることには変わりない。だからマージ前に必ず Kou が見る。
- **.github/workflows/*.yml を変えない。** 検証の追加は `package.json` のスクリプトで行う（AGENTS.md の方針）。取り込みワークフロー（`ticket-sales-sync.yml` など）を起動しない。開いている自動の Draft（#431 など）に触らない。
- **同じ PR で文書を直す**（AGENTS.md「ドキュメント更新ルール」、`docs/documentation-policy.md`）。文書更新が要らないときも、PR 本文に理由を書く。
- **シークレットを出さない。** `GITHUB_TOKEN` / `GITHUB_TOKEN_SANGA` を表示・エコー・ログ・PR 本文に出さない。git remote の URL に埋め込まない。
- **データを作り足さない。** CSV に無い値（生年月日、出身地、身長、読み、在籍年など）を推測や記憶で足さない。空は空のまま。CSV の `確認状況`・`出典の種類` などの内部メモを、公開 JSON・HTML・PR 本文・コミットメッセージに写さない。出典 URL や Wikipedia へのリンクも入れない。
- **新しい外部依存を足さない。** npm パッケージ、CDN、外部ホストの Web フォント、外部スクリプト、iframe、画像は使わない。Node 標準（`node:test` / `node:assert` / `vm`）だけで書く。足さないと実現できない理由が出たら、足さずに止まって報告する。
  - **例外（Q3 のみ）:** 見た目の正本 `docs/design/career-sanga-DESIGN.md` が指定する自己ホストの OFL フォント（Shippori Mincho と JetBrains Mono。woff2）だけ足してよい。Google Fonts などの CDN は使わない。各フォントの `OFL.txt`（著作権表示とライセンス文面）をフォントファイルの隣に置き、`docs/source-and-license.md` にも書く。DESIGN.md に無いフォントは足さない。
- **選手写真・エンブレム・公式の文章や表・クラブカラーの模倣・ロゴは使わない。** 既存の `players.json`、`assets/players/`、`assets/logos/`、`assets/thumbs/` を、クイズの HTML/JS/CSS/JSON から参照しない（検査で落とす。§5.1）。配色は中立にする（Kou 決定。13:08 JST に方向 B「スカウティングファイル」を選択。**21:00 JST、ページ地はいまの入口と同じ背景**（`#2a0a2b` の地、放射グラデーション、CSS の 3 ブロブ）。マニラ紙のトークンは設定パネル・カード・四択・結果の面に使う。トークンと禁止は `docs/design/career-sanga-DESIGN.md` が正。クラブの紫 `#72246C` と金 `#d4af37` を主役にしない。紫はページ地としてだけ使う）。共通トップバー（`assets/topbar.css`）は既存のまま使う。
- **個人を追う情報を作らない・送らない・保存しない。** Cookie、`localStorage` / `sessionStorage` / IndexedDB、端末 ID、セッション ID、IP、UA、リファラ、URL のクエリを、クイズのコードで読み書きしない。設定や途中経過も保存しない（リロードで初期状態に戻る）。
- **既存のページ・データ・保存形式を変えない。** `index.html`、`tools.json`、`build-seo.mjs` の `PAGES`、`sitemap.xml`、OGP 画像、既存ページの CSS/JS、`public/assets/quiz-events.js`（`ENDPOINT` を含む）、Worker、`career-quiz.json`、`career-quiz-core.js` は触らない。Q3 で足すのはページ本体と CSS/JS、DESIGN.md のコピー、指定の自己ホストフォント、静的検査の 1 行、文書、および §5.3 の privacy の「準備中」直しだけ。最後に `git diff --stat origin/main` で確かめ、PR 本文に「既存ページの変更なし」（許可したファイル以外）と書く。
- **アクセシビリティとスマホ（幅 390px）を守る。** 意味のある HTML 要素、キーボードだけで最後まで遊べる、フォーカス表示、操作対象は 44px 前後、色だけに頼らない（正解/不正解は文字でも出す）、`prefers-reduced-motion` で動きを止める、読み上げに結果が伝わる（`aria-live`）。
- **PR のタイトル・本文・報告は日本語。** 1 PR = 1 ブランチ。マージ済みのブランチに積まない（`docs/parallel-work-policy.md`）。ブランチ名は作業が分かるもの（例: `claude/career-quiz-data`）。
- **既存の取り決めは `AGENTS.md`・`docs/codex-workflow.md`・`PROJECT_CONTEXT.md` に従う。** 作業開始時に `PROJECT_CONTEXT.md` を読み、変えたら `updated` も更新する。

---

## 1. 目的

京都サンガに在籍した選手（今のチーム 42 人＋OB 255 人＝297 人）を、育ちの経路（小学・中学・高校・大学、設定によってはプロの在籍順）から当てる、非公式のファン向け四択クイズを、SANGA TOOLBOX の1ページとして作る。会員登録なし。写真なし。1回 10 問、1問 10 点を「ヒントを開いた枠の数」で按分、結果画面に合計点と（回数がたまれば）偏差値。

名前は仮称「キャリアサンガ」のまま出す（Kou 決定）。入口への掲載・sitemap・シェア画像は、**名前が固まって Kou が OK を出してから**で、この指示の範囲外。

---

## 2. 前提と、最初に読むもの

### 2.1 読む順

1. `AGENTS.md`、`docs/documentation-policy.md`、`docs/project-structure.md`（無条件）
2. `/workspace/nova/career-sanga-quiz-spec.md` を**全文**（正本）
3. `/workspace/nova/career-sanga-data/README.md` の「方針（データの入れ方）」と、2026-12-04 追記の各節
4. `docs/site-index.md`（「公開ページ共通のトップバー」）、`docs/source-and-license.md`、`PROJECT_CONTEXT.md`
5. 見た目の正本: この指示と一緒に渡す `career-sanga-DESIGN.md`（方向 B「スカウティングファイル」）。**Q3 では内容を変えずに** `docs/design/career-sanga-DESIGN.md` として同じ PR に入れる（リポジトリ内パスの調整と誤字だけ可）。Q3・Q4 の画面は、このファイルに従う。
6. 既存ページの手本: `public/squad.html`（head・トップバー・`analytics.js`）、`public/assets/topbar.css`
7. 検査の手本: `tools/validate-players.js`、`tools/validate-tools.js`、`tools/check-static-assets.mjs`（`checkHtmlReferences`）、`tools/asset-versions.mjs`（`?v=` は HTML・JS・データを走査して管理される）、`tools/build-seo.mjs`
8. 計測と問い合わせの計画（Cubo、履歴）: `/workspace/sanga/instructions/contact-and-quiz-events-plan.md`、`quiz-events-worker.md`、`contact-google-form-link.md`、`privacy-draft.md`。PR1・PR2 は済み。現行の正は main の実装と `docs/workers.md`、`docs/quiz-events.md`、`public/privacy.html`、`public/assets/quiz-events.js`。見えない計画書を推測で作り直さない。

### 2.2 現状（Cubo、2026-12-05 21:17 JST / Asia/Tokyo。main = `438ed20`＝#437 マージ後）

- **Q3 を始めてよい。** PR1（#434、お問い合わせと privacy）、PR2（#436、計測 Worker と送信ヘルパー。`quiz_finished` v2 を含む）、Q1（公開 JSON と検査。学校名は #435 の高校と #437 の中学・小学）、Q2（`career-quiz-core.js`。#437 で表示名を「やさしい」に）は、すべて `main` に入っている。§8 の「Q3 開始時点でファイルが無い」条件は、この tip では満たされている。
- **サイトの本番は、#437 のあと未デプロイ。** 公開中の `career-quiz.json` は高校の表記までそろえた版、`career-quiz-core.js` の表示はまだ「易しい」。どちらもどのページからも読まれない。Worker は 2026-12-05 20:45 JST にデプロイ済み（バージョン `36077059-6834-4b7b-8441-f906980319b9`）。Q3 のページをサイトに出すのも、Kou のデプロイ OK が別途要る（マージだけでは出ない）。
- **宿題のうち、値は揃っているもの:** フォーム URL は `tools/site-links.json` の `contactFormUrl` に入っている（#434。本番に出ている）。`quiz-events.js` の `ENDPOINT` は `https://sanga-quiz-events.koteikara.workers.dev/`。`privacy.html` に `［未定` は残っていない（最終更新日は 2026年12月5日）。これらを空に戻さない・仮の値に差し替えない。
- **まだ残るもの（Q3 では決めない）:** 名前は仮称のまま、入口・sitemap・OGP への掲載はしない、集計の自動化は Kou の OK 待ち。
- 公開ページは `tools/build-seo.mjs` の `PAGES` で OGP・canonical・sitemap を管理する。クイズページは今回 **`PAGES` に入れない**（sitemap に載せない）。代わりに `<meta name="robots" content="noindex">` を置き、入口掲載の PR で外す。
- 公開ページ共通のトップバーは `assets/topbar.css` ＋ `<header class="topbar">`。`analytics.js`（Cloudflare Web Analytics は本番ホストのときだけ）を defer で読む。

---

## 3. 確定している決定（Kou。仕様の冒頭および「追加の決定」どおり）

12:02 JST の承認に加え、12:17・13:08・14:35・20:57・21:00 JST の決定、および難易度の並び A（#437、指示が無かったので既定）を含む。

| 項目 | 決定 |
| --- | --- |
| 名前 | 仮称「キャリアサンガ」のまま v1 を出す。ハッシュタグ `#キャリアサンガ` |
| 答え方 | 四択のみ（自由入力なし） |
| ウィキのみの表示 | 出題中は出さない。発表のあと（正解・不正解・スキップのどれでも）、**開いた枠にウィキのみの段があるときだけ**出す（選手単位ではない。§5.2） |
| 今のチームの難易度 | 出さない（モードごとの一括） |
| OB・全員の難易度 | やさしい / ふつう / むずかしい（むずかしいはプロも含むのときだけ）に加え、**「指定なし（混ぜる）」**を置く。値は `mixed`。プールはそのモード・対象の出題可を全部混ぜる |
| 非公式の一文 | 「京都サンガF.C.」と書く |
| 寄付 | 置かない |
| 18 歳未満 | **外さない。名簿にいれば出す。**（除外フィルタも、生年のデータも、フックも作らない） |
| 同名（パウリーニョ M201 / M398） | データには両方残す。表示の区別（ラベルの追加など）はしない。**正解として同じ回に 2 人を出さない。1 つの四択に同じ名前を並べない。** 別の問の不正解として同名が出ることは防がない（狭いプールで四択が作れなくなる恐れ。文書の書き方は F2） |
| 枠・按分 | 承認済み（§5.2） |
| 偏差値の集計 | 直近 90 日、母集団の標準偏差（÷N）。表示の下限（100 回・sd=0）は仕様どおり。**集計の自動化は Kou の OK 待ち。この指示では作らない・有効にしない**（§5.4） |
| 配色・見た目 | 中立。方向は **B「スカウティングファイル」**（Kou、2026-12-05 13:08 JST）。**ページ地はいまの入口と同じ背景**（Kou、2026-12-05 21:00 JST。紙はカード・設定・結果の面）。トークン・書体・コンポーネント・禁止は `docs/design/career-sanga-DESIGN.md` が正（Q3 で入れる。原稿はこの指示に添付する DESIGN.md）。クラブの紫 `#72246C` を主役にしない（§0） |
| 難易度の表示名 | `easy` の表示は **「やさしい」**（Kou、2026-12-05 20:57 JST。#437）。値は `easy` のまま |
| 難易度の並び | **A（現状維持）**。やさしい → ふつう →（むずかしい →）指定なし（混ぜる）。#437 でコードの順は触っていない。Q3 でも並びを変えない |
| シェア文 | テキストに `https://sangasanga.stars.ne.jp/career-quiz.html` を付ける。3 行目は「ヒント・対象・難易度」。`mixed` のときシェア文だけ「混ぜる」（画面は「指定なし（混ぜる）」のまま）。今のチームでは難易度を省く。偏差値は入れない（Kou、14:35） |

---

## 4. PR の分け方と順

先行（別の指示書。**済み**）:

| 先行 | 中身 | 状態 |
| --- | --- | --- |
| PR1（#434） | `tools/site-links.json`、`data-site-link="contact-form"`、`privacy.html` | **マージ済み。サイトに出ている。** フォーム URL 入り。最終更新日は 2026年12月5日。`［未定` は無い |
| PR2（#436） | `workers/quiz-events/`、`public/assets/quiz-events.js`、privacy の計測の節 | **マージ済み。** Worker は 2026-12-05 20:45 JST にデプロイ済み。付録 A の `quiz_finished`（`v: 2`）と、v1 への `runId` / `mixed` も **実装済み**。ヘルパーに `finished()` がある。`ENDPOINT` は `https://sanga-quiz-events.koteikara.workers.dev/` |

この指示書の PR:

| 順 | PR | 中身 | 依存 | 着手 |
| --- | --- | --- | --- | --- |
| Q1 | データ | `public/data/career-quiz.json`、`tools/validate-career-quiz.js`、検査、データの文書 | — | **済み**（学校名は #435 の高校、#437 の中学・小学。表示名「やさしい」の検査文も #437） |
| Q2 | ロジック | `public/assets/career-quiz-core.js`、`tools/check-career-quiz-core.mjs`、ロジックの文書 | — | **済み**（#437 で `easy` の表示を「やさしい」に。値と並びは不変） |
| Q3 | ページ本体 | `public/career-quiz.html`、`assets/career-quiz.js`（UI）、`assets/career-quiz.css`、`docs/design/career-sanga-DESIGN.md`（原稿をコピー）、DESIGN.md 指定の自己ホストフォントと `OFL.txt`（使う場合）、`quiz_answered` / `quiz_share_clicked` の送信（`runId` はメモリ上の 1 始まり連番。**10000 未満**。§5.3）、お問い合わせ・プライバシーへのリンク、privacy の「準備中」の一文を直す、静的検査、文書、スクリーンショット（1366/390 と break-ui）、DESIGN.md との自己点検 | 済み（PR1・PR2・Q1・Q2 は `main` に入っている） | **今から。起点は `438ed20`** |
| Q4 | 偏差値 | **既存の** `finished()` を結果画面から呼ぶ（Worker もヘルパーも作り直さない）、`public/data/career-quiz-stats.json`（初期は空）と検査、結果画面の偏差値表示、privacy に `quiz_finished` の項目を足す、文書、スクリーンショット | Q3 のマージ（付録 A は #436 で入済み） | Q3 のあと |

- **Q3 のサイト本番デプロイは、Kou の OK が別途要る。** マージしただけでは `public/` は本番に上がらない。privacy.html を変えたら、最終更新日をそのデプロイ日（Asia/Tokyo）に合わせる。`［未定` が残ると `check:static` が落ちる（#434 の仕掛け）。
- 作業開始時に、手元の `main` が `438ed20` 以降であることと、`tools/site-links.json`、`public/privacy.html`、`public/assets/quiz-events.js`（`ENDPOINT` と `finished`）があることを確かめる。無ければ **止まって報告**（この tip では揃っている。自分で作り直さない）。
- フォーム URL は入っている。`contactFormUrl` を空に戻さない。偽の URL に差し替えない。
- 入口（`tools.json`）、`PAGES`、sitemap、OGP/シェア画像は、どの PR でも触らない。名前の最終確認のあと、別の指示書で行う。

---

## 5. 仕様

### 5.1 データ変換と検査（Q1）

**入力（どちらも必須）:**

- `career-list-297.csv`（utf-8-sig）。**297 行・19 列**であること。Q3 では再生成しない。もし後で再生成するなら、#435 の高校と #437 の中学・小学を入れた CSV を使う。Cubo の作業箱に残っていた sha256 `57561113e64f8282f4252db7cea0dbe927a1345b7c313decf17db38a6f96c7b0` は **#435 前**（「高等学校」が残っている）なので使わない。件数が付録 B と違えば止まる。
- `pro-clubs.csv`（utf-8-sig）。`proWikiOnly` を作るため。Cubo 確認時は 2,193 データ行、sha256 `c68e69bd3cecf6a30b456350c9415aa1f130f898dfcd141472a497d362ed55a6`。列は `master_id` / `順` / `プロ経歴表記` / `出典区分` ほか（ほかの列は公開 JSON に出さない）。

Kou から添付されるか、`/workspace/nova/career-sanga-data/` にあればそこから読む。どちらかが無ければ止まって報告（作らない・思い出して埋めない）。

**生成時の必須検算（不一致なら JSON を出さず失敗する）:** `pro-clubs.csv` で `順` がある行だけを使い、`master_id` ごとに `順`（整数）で昇順に並べる。`順` は各選手で重複なく `1..N` であること。その `プロ経歴表記` の列が、`career-list-297.csv` の同じ `master_id` の「在籍チーム（プロ経歴）」を `→` で分けた列と、**件数も文言も完全一致**すること。各行の `出典区分` は空でなく、`公式確定` / `ウィキのみ（出典未確認）` / `Wikidataのみ（出典未確認）` のいずれかであること。プロ経歴が空の選手に `順` のある行が無いこと。1件でも違えば生成を止め、相違した `master_id` と中身を報告する（推測で合わせない）。

**出力:** `public/data/career-quiz.json` だけをコミットする。**生成スクリプトと CSV（`pro-clubs.csv` を含む）はリポジトリに置かない**（確認状況・内部メモ・クラブ QID などがある）。生成は使い捨てのスクリプトを `/tmp` などで走らせ、PR 本文に「入力 CSV の行数と sha256」「突き合わせの結果（対象人数・不一致 0 件）」「出力の件数」を書く。

スキーマ（仕様 §5。1 選手 1 行で書き、diff を読みやすくする。UTF-8、BOM なし、末尾改行）:

```json
{
  "version": 1,
  "generated": "2026-12-04",
  "quiz": "career-quiz",
  "players": [
    { "id": "M356", "name": "福岡慎平", "group": "now", "position": "MF",
      "stages": { "elementary": "…", "juniorHigh": "…", "high": "…", "pro": "京都" },
      "wikiOnly": ["high"], "proSource": "official",
      "eligible": { "school": true, "pro": false, "schoolStages": 3 } }
  ]
}
```

（`generated` は**データの基準日** 2026-12-04。生成した日ではない。例の `stages` の値の「…」は省略。実データは **必ず CSV から作る**。仕様 §5 の例の福岡慎平は `proSource: "official"` なので `proWikiOnly` は置かない。`official_and_wiki` の例: 平賀大空は `stages.pro` が `京都→モンテディオ山形（期限付き）`、`proWikiOnly` は `[1]`。）

列の対応:

| JSON | CSV の列と変換 |
| --- | --- |
| `id` | `master_id`（297 件すべて一意） |
| `name` | `名前`（前後の空白だけ除く。表記はそのまま。`ＦＣ` などの全角も、NFKC などの正規化をせずそのまま） |
| `group` | `区分`: `今のチーム` → `now` / `OB` → `ob`。ほかの値はエラー |
| `position` | `ポジション`（`GK` / `DF` / `MF` / `FW`。ほかはエラー） |
| `stages.elementary` / `juniorHigh` / `high` / `university` | `小学年代` / `中学年代` / `高校年代` / `大学`。空なら**キーごと省略**。値は CSV の表記のまま（「在籍チーム名（在籍学校名）」、複数は `→`） |
| `stages.pro` | `在籍チーム（プロ経歴）`（`→` でつないだ 1 行文字列のまま。空なら省略。ここで分割しない） |
| `wikiOnly` | `ウィキのみ欄`（`;` 区切り。全角 `；` も許す）を `小学`→`elementary`、`中学`→`juniorHigh`、`高校`→`high`、`大学`→`university` に変換した配列。空なら**キーごと省略**。値が上の4つ以外、または**その段が空**ならエラー |
| `proSource` | `プロ経歴の区分`: `公式確定`→`official`、`公式＋ウィキ後半`→`official_and_wiki`、`ウィキのみ`→`wiki`、`Wikidataのみ`→`wikidata`。`空` または `空（…）` で始まる値と、プロ経歴が空の人は**キーごと省略**。上以外の値はエラー |
| `proWikiOnly` | `pro-clubs.csv` の、その `master_id` で `順` がある行を順に並べ、`出典区分` が `公式確定` **ではない**行の位置（**0 始まり**、左が古い）を昇順の整数配列にする。全部が公式確定なら、またはプロ経歴が空なら、**キーごと省略**。出典 URL や区分の文言は JSON に出さない |
| `eligible.schoolStages` | `stages` の学校4欄のうち空でない数（0〜4） |
| `eligible.school` / `eligible.pro` | 下の規則 |

**公開 JSON に入れない列:** `プロ前の経歴`、`在籍チーム空`、`在籍年度`、`出典の種類`、`確認状況`、`今回埋めた欄`、`プロ経歴の出典種類`、`プロ経歴の確認状況`、および `pro-clubs.csv` の公式表記・QID・年月日など（キーとして出さない。値の一部が混ざるのも不可）。`出典区分` の文言も出さない（位置の配列だけ）。

**出題可否（仕様 §4。生成時に付ける）:**

- 「学校段」= 小学・中学・高校・大学のうち値が空でない欄。
- 「サンガ系」= チーム名に `京都サンガ` / `京都パープルサンガ` / `パープルサンガ` / `サンガF.C` / `サンガFC` / `サンガユース` / `サンガU-` のどれかを含む。`Jrユース` だけでは判定しない。
- ある学校段が**識別できる** = その欄を `→` で分けた要素のうち、1つ以上が「末尾の全角括弧（学校名）を除いたチーム名がサンガ系ではない」または「括弧の学校名が空でない」。
- `eligible.school` = 学校段が 2 つ以上、**かつ**識別できる学校段が 1 つ以上。（プロの有無は問わない）
- `eligible.pro` = プロの 1 行が空でなく、`→` で分けた要素のうち「（期限付き）を除いて `京都` と等しくない」ものが 1 つ以上。

297 人全員を載せる。どちらにも出ない 21 人も載せる（`eligible` が両方 false。後で条件を緩めるときのため）。

**`tools/validate-career-quiz.js`（新規。`package.json` の `check:data` に足す。件数は `--expected-count 297` のように引数で渡す。`validate-generated-matches` と同じ作り）:**

1. スキーマが上のとおり（キーの許可リスト。余分なキーはエラー。`version` は 1、`quiz` は `career-quiz`、`generated` は `YYYY-MM-DD`）。
2. `id` が一意。`name` が空でない。`group` / `position` / `proSource` が許可値。`stages` の値は空でない文字列。`wikiOnly` は、`stages` に存在する学校段のキーだけ。
3. **`http` / `://` / `www.` / `wikipedia` / `wikidata.org` を含む文字列が JSON のどこにも無い**（`proSource` の値 `wikidata` は列挙値なので除く。判定は値の文字列に対して行う）。
4. `eligible` を、検査側で **`stages` から自前で再計算**し（生成スクリプトとは別実装にする）、JSON の値と一致する。
5. 件数が付録 B と一致する（297 / 今 42 / OB 255 / 出題可: 学校 194・プロ 257 ほか、`proWikiOnly` の内訳も）。数は `--expected-*` 引数か、検査の定数に置き、文書の数と一致させる。
6. **ヒントに答えが含まれない:** どの `stages` の値にも、その選手の `name`（中点 `・` を除いたものを含む）が部分文字列として現れない。
7. クイズの `public/career-quiz.html`、`public/assets/career-quiz*.js`、`public/assets/career-quiz.css`（あれば）の中に `players.json`、`assets/players/`、`assets/logos/`、`assets/thumbs/`、`assets/squad/` の文字列が無い。（Q3 でファイルが増えたら自動でその対象になる）
8. 仕様にない列（生年・年齢・出身地・URL など）のキーが無い。
9. **`proWikiOnly` の形と、`stages.pro`・`proSource` との整合**（公開 JSON だけで見る。`pro-clubs.csv` はリポジトリに無いので、CI は CSV 突き合わせをしない。CSV との一致は生成時の必須検算で担保し、PR 本文に結果を書く）:
   - 置くなら、重複のない昇順の整数配列。各値は `0` 以上、`stages.pro` を `→` で分けた枠数 `N` 未満。空配列は置かない（キーを省略する）。
   - `stages.pro` が無い、または `proSource` が無い／`official` なら、`proWikiOnly` は無い。
   - `proSource` が `wiki` または `wikidata` なら、`proWikiOnly` は `0..N-1` の全部。
   - `proSource` が `official_and_wiki` なら、`proWikiOnly` は空でなく、かつ `N` 個全部でもない（公式の枠とウィキの枠が両方ある）。
10. **学校名の表記（#435・#437 で済み。公開検査は残す）:**
    - 学校段のどこにも「高等学校」が無い。高校段は、県立・府立・都立・道立・私立が無いこと、「市立」を含むなら `市立船橋高校`・`市立浦和高校`・`市立西宮高校` のどれかと完全に一致すること、末尾が略称の「高」でないこと（#435）。
    - 中学段・小学段は、`→` で分け、さらに `／` で分けた部分ごとに学校名を取り出し、末尾が略称の「中」（「中学校」「中等教育学校」で終わらない）または「小」（「小学校」で終わらない）でないこと（#437。許可リストは空）。
    - 値の書き換えは非公開 CSV 側。生成スクリプトは黙って書き換えない（規則に合わなければ止める）。**Q3 では `career-quiz.json` を作り直さない・触らない。** この箱に残っている古い CSV（sha256 `57561113e64f8282f4252db7cea0dbe927a1345b7c313decf17db38a6f96c7b0`）は #435 前なので、再生成に使うと高校の表記が戻る。
    - 既存の検査 9・10 を弱めない・外さない。

エラーメッセージは日本語。成功時に `選手 297 / 今 42 / OB 255 / 学校出題可 194 / プロ出題可 257 / proWikiOnly あり 228（official_and_wiki 64・wiki 162・wikidata 2）…` を1行出す。

出典・権利（同じ PR）: `docs/source-and-license.md` の「現在の棚卸し」表に 1 行足し、確認基準日を更新する。文は仕様どおり: 「`public/data/career-quiz.json`｜Wikidata（CC0）を土台に、公表済みの事実を手で確認したもの。公式の文章・写真は含まない。出典 URL・確認状況は非公開の作業メモにある」。出典ログ（`sources.md` など）は `public/` にも公開リポジトリにも入れない。

### 5.2 ゲームのロジック（Q2。画面から独立した純粋関数）

`public/assets/career-quiz-core.js`（`window.CareerQuizCore` を生やす即時関数。Node の `vm` でも読めるように、`window` が無ければ `globalThis` に生やす）。**乱数は引数で差し替えられるようにする**（`rng: () => number`）。以下をテストで固定する（`tools/check-career-quiz-core.mjs`、`package.json` の `check:career-quiz` を作って `check:static` から呼ぶ）。

**設定（`setting`）:** `{ mode: "school" | "pro", target: "current" | "ob" | "all", difficulty: null | "easy" | "normal" | "hard" | "mixed" }`。`mode` は「学生時代のみ」=`school`、「プロも含む」=`pro`。`target` は「今のチーム」=`current`（`group: now`）、「OB」=`ob`、「全員」=`all`。`difficulty` の `mixed` は画面の「指定なし（混ぜる）」。今のチームだけ `null`（難易度 UI を出さない）。

**選べる設定は次の 16 通りだけ。**

| 対象 | ヒント | 難易度 |
| --- | --- | --- |
| 今のチーム | 学生時代のみ / プロも含む | なし（`null`）。一括 |
| OB・全員 | 学生時代のみ | やさしい / ふつう / **指定なし（混ぜる）**（「むずかしい」は無い） |
| OB・全員 | プロも含む | やさしい / ふつう / むずかしい / **指定なし（混ぜる）** |

画面の並びもこの表の順（**A。やさしいが先頭**。#437 で確定。`difficultyOptions()` が返す順）。Q3 で並びを入れ替えない。

難易度の決め方（`schoolStages` から機械的に。対象が OB または全員で、やさしい・ふつう・むずかしいを選んだとき）:

- 学生時代のみ: 3 以上 = やさしい、2 = ふつう。
- プロも含む: 3 以上 = やさしい、1〜2 = ふつう、0 = むずかしい。
- **指定なし（混ぜる）**（`mixed`）: 上の区分を使わず、そのモード・対象で `eligible[mode]` が true の選手をすべてプールにする。

**出題対象（プール）** = `group` が対象に合い、`eligible[mode]` が true で、難易度が合う選手（`mixed` または今のチームなら難易度で絞らない）。付録 B の人数と一致すること（テストで確認）。プールが **4 人未満**の設定は、設定画面で選べなくする（無効にして理由を出す）。プールが **10 人未満**なら、その人数だけ出題し、「この設定は N 人」と画面に書く。

**1 問の組み立て:**

- 1 回の問は最大 10。重複なし（同じ `id` は 1 回のプレイで 1 度だけ）。**同じ `name` の選手を、正解として 1 回のプレイに 2 人入れない**（現データでは `パウリーニョ` が M201・M398 の 2 人。データには両方残し、名前の横に区別のラベルは付けない。**1 つの四択に同じ名前を並べない。** 別の問の不正解として同名が出ることは防がなくてよい）。
- **枠（box）:**
  - 学校段を 小学 → 中学 → 高校 → 大学 の順に、**値がある段だけ**、1 段 1 枠。ラベルは `小学` / `中学` / `高校` / `大学`（空の段があってもラベルは詰め直さない。空の段は枠もラベルも作らない）。中身は `stages` の文字列そのまま（`→` を含んでよい）。
  - `mode` が `pro` のときだけ、続けて `stages.pro` を `→` で分け（前後の空白と空要素を除く）、**1 クラブ 1 枠**、ラベルは `プロ1`、`プロ2`、…。左が古い順。`京都` も消さない。`（期限付き）` は表記のまま。年は出さない。
  - `プロ前の経歴` は使わない。ポジションは出題中に出さない。
  - 枠の数 `N` は、`school` で 2〜4、`pro` で 2〜22（現データ）。
- 問題を出した時点で `N` 個の枠をラベル付きで並べ、中身を伏せる。**1 枠目は最初から開く。** 「次のヒント」で、古い順に 1 枠ずつ開く。
- **四択:** 正解 1 人＋不正解 3 人。不正解は同じ設定のプールから、**同じポジションを優先**して引く。同じポジションが 3 人そろわなければ、同じプールの全体（ポジション問わず）から足す。**正解と同じ `name`** や、選択肢どうしで同じ `name` は入れない。選択肢の表示は `name` だけ。並びは乱数で混ぜる。
- 答えは、ヒントを足す前（1 枠目だけ）でも出せる。選んだら 1 回で判定し、**不正解でもスキップでもその問は終わり**。正解を出して次へ進む。やり直しはしない。
- 正解の発表で、`name`・`position`・その問に出した全枠（開けなかった枠も含めて）を見せる。
- **ウィキのみの注記:** 発表のとき（正解・不正解・スキップのどれでも）、**回答した時点で開いていた枠**のなかにウィキのみの段が 1 つでもあれば、小さく「一部の経歴はウィキのみ（未確認）です」と、訂正フォームへの案内を出す。出題中には出さない。開けなかった枠を発表で見せても、その枠だけでは注記を出さない。判定（学校でもプロでも同じ）:
  - 学校の枠: その段のキーが `wikiOnly` に含まれていれば、その枠はウィキのみ。
  - プロの枠: 左から 0 始まりの位置 `i` が `proWikiOnly` に含まれていれば、その枠はウィキのみ（`official_and_wiki` でも、開いたプロ枠が配列にあれば出す。`proSource` の値だけで決めない）。
  - `proWikiOnly` が無い（全部公式、またはプロ枠が無い）なら、プロ枠からは出さない。

**得点:**

- 枠が `N` 個の問で、`k` 個開いた時点で正解したら `ceil(10 × (N − k + 1) ÷ N)` 点。**整数演算で切り上げる**（`Math.floor((10*(N-k+1) + N - 1) / N)`。浮動小数の誤差を避ける）。不正解とスキップは 0 点。
- 固定するテスト値: `N=2` → [10, 5]、`N=3` → [10, 7, 4]、`N=4` → [10, 8, 5, 3]、`N=5` → [10, 8, 6, 4, 2]、`N=6` → [10, 9, 7, 5, 4, 2]、`N=22` の最後 = 1。どの `N` でも `k=1` は 10、正解の点は 1 以上で、`k` が増えると減る（増えない）。
- 合計は各問の点の和（10 問なら満点 100）。

**結果:** 合計点、正解数、各問「`N` 枠中 `k` 枠目で正解」/「不正解」/「スキップ」。シェア文（下）。「もう一度遊ぶ」。

**シェア文（テキストのみ。選手名は入れない。写真なし）:**

```
キャリアサンガ 10問チャレンジ 73点（8/10）
🟢🟢🔴🟢🟢🟢🔴🟢🟢🟢
学生時代のみ・OB・ふつう
#キャリアサンガ
https://sangasanga.stars.ne.jp/career-quiz.html
```

- `10問` は実際の問数（10 未満ならその数）。🟢=正解、🔴=不正解またはスキップ。設定の 1 行（3 行目）は「ヒント・対象・難易度」の順。難易度が無い設定（今のチーム）では難易度を省く（例: `学生時代のみ・今のチーム`）。`mixed` のときはシェア文だけ短く「混ぜる」と書く（例: `学生時代のみ・OB・混ぜる`）。画面のラベル・`difficultyOptions()`・`settingLabel()`・`LABELS.difficulty.mixed` は「指定なし（混ぜる）」のまま（Kou、14:35）。最後の行にページ URL を付ける。偏差値はシェア文に**入れない**（v1）。この「混ぜる」だけの短縮は core の `shareText()` だけの変更（#432 の F3）。
- シェアの手段: コピー、X（`https://x.com/intent/post?text=…`。`text` に URL も含める。`url=` パラメータは使わない）、LINE（`https://line.me/R/msg/text/?` ＋ URL エンコードした本文）、対応端末では `navigator.share`（無ければボタンを出さない）。外部へのリンクは `target="_blank" rel="noopener noreferrer"`。`utm_` などの付加クエリを付けない。コピーは `navigator.clipboard` が使えないときの代替（選択して手でコピーする `<textarea readonly>` 等）を用意する。

**偏差値の計算（純粋関数。表示は Q4）:** `deviation(stat, score, total) = round(50 + 10 × (score − stat.mean) ÷ stat.sd)`。次のどれかなら `null`（出さない）: `total !== MAX_QUESTIONS`（10。自分の回が 10 問でないとき。`total` が数でない・省略も同じ）、`stat.n < 100`（定数 `DEVIATION_MIN_COUNT = 100`、仮の線。1 か所だけに置く）、`sd <= 0`、`sd` や `mean` や `score` が数でない。`stat.sd` は **母集団の標準偏差**（÷N。標本の ÷(N−1) ではない）を想定する。集計側（自動化は Kou の OK のあと）も同じ定義にし、母集団は **同じ設定で `total === 10` の回だけ**。表示関数は JSON の `sd` をそのまま使い、こちらで作り直さない。`total` の判定は core に置く（#432 の F1。Q4 に先送りしない）。

### 5.3 画面（Q3）

ファイル: `public/career-quiz.html`（直下の1ファイル。フォルダ型にしない）、`public/assets/career-quiz.js`、`public/assets/career-quiz.css`、読み込む `assets/career-quiz-core.js`、`assets/quiz-events.js`、`data/career-quiz.json`。`?v=` は `npm run fix:asset-versions` に任せる。

**見た目は `docs/design/career-sanga-DESIGN.md` に従う。** この指示と一緒に渡された DESIGN.md（方向 B「スカウティングファイル」）を、Q3 の PR で `docs/design/career-sanga-DESIGN.md` にコピーする。中身を要約したり、別の方向に書き換えたりしない（リポジトリ内パスの調整と誤字だけ可）。配色（トークン）、書体、間隔、角と線、コンポーネントの形、動き、禁止事項、break-ui は DESIGN.md が正。動き・挙動の仕様（枠を古い順に開く、四択、文言、計測、フォーカスの移動など）はこの指示書 §5.3 と仕様が正。食い違ったら仕様とこの指示の挙動を優先し、見た目だけ DESIGN.md に合わせ、PR 本文に書く。

ページ地は、2026-12-05 21:00 JST の決定どおり、いまの入口と同じ CSS 背景にする（値と組み方は DESIGN.md §2.1）。`career-quiz.css` へ同じ値をコピーし、`public/assets/index.css` を出典とするコメントを付ける。共有ファイル化や `index.css` の読み込み、入口ファイルの変更はしない。WebGL の星雲と `index-nebula.js` / `index-motion.js` は入れない。背景用の新しい JS も書かない。設定パネル・資料カード・四択・結果はマニラ紙の面のまま。紫の地に直接置く文字（ページタイトル、パネル外の見出し、フッター、リンク）は白 / `--ink-dim-on-backdrop`。`--tab`（`#7A2E0E`）は地の上の文字やフォーカスに使わない。地の上のフォーカスは DESIGN.md の明るいリング（`--focus-on-backdrop`）。`prefers-reduced-motion: reduce` でブロブのアニメを止める。クラブの紫 `#72246C` は主役・アクセントにしない。

自己ホストフォントを足す場合: DESIGN.md が指定した Shippori Mincho と JetBrains Mono だけ。woff2 は例として `public/assets/fonts/`。各ディレクトリまたはファイルの隣に、そのフォントの `OFL.txt` を置く。`docs/source-and-license.md` に書体名・ライセンス（SIL OFL 1.1）・ファイル場所を追記する。CSS の `@font-face` はローカルパスだけ（CDN の URL を書かない）。`?v=` と静的検査の対象に含める（HTML または CSS から参照されるなら、`check-static-assets.mjs` / `fix:asset-versions` の既存の仕組みに乗せる。新しい検査の枠を足す必要が出たら、足さずに止まって報告する）。

初稿のあと、DESIGN.md 末尾の自己点検リストを項目ごとに埋め、§7.2 のスクリーンショット（1366 と 390、break-ui を含む）と照合する。PR 本文にその結果を書く。

head: `lang="ja"`、viewport、`<title>キャリアサンガ | SANGA TOOLBOX</title>`、`description`、`<meta name="robots" content="noindex">`。canonical・OGP・`twitter:card` は**置かない**（`PAGES` に入れないため。入口掲載の PR で足す）。`analytics.js` を defer。共通トップバー。`<noscript>` に「このクイズは JavaScript が必要です」。

画面は 3 つの状態（1 ページ内で切り替え。URL のクエリやハッシュを状態に使わない）:

1. **設定:**
   - ページの目立つ位置に非公式の一文: 「京都サンガF.C. の非公式ファン向けクイズです。クラブの公式サイトではありません。」
   - 削除・訂正はこちら: `data-site-link="contact-form"` のリンク（新しいタブ。PR1 の文言・書き方に合わせる）。
   - データの考え方を短く: 「公表されている事実を人手で整理しています。誤りがあるかもしれません。公式の文章や写真は使っていません。」
   - プライバシーポリシー（`privacy.html`）へのリンク。
   - 選ぶもの: ヒント（学生時代のみ／プロも含む）、対象（今のチーム／OB／全員）、難易度（対象が今のチームなら**出さない**。OB・全員なら、§5.2 の表の選択肢。ラベルは「やさしい」「ふつう」「むずかしい」「指定なし（混ぜる）」（#437。値は `easy` など））。**難易度は必ず選ぶ。初期値は「ふつう」**。学生時代のみでは「むずかしい」を出さない（無効にもしない。選択肢自体を置かない）。選べない組み合わせは無効にして理由を書く。途中変更は無し（次のプレイから効く）。プールの人数を設定のそばに出す（読み込んだ JSON から数える。`mixed` はそのモード・対象の出題可の合計）。
   - 「はじめる」。
2. **出題:** 「3 / 10 問」、現在の合計点（出してよい）、枠の一覧（ラベル付き。開いた枠は中身、閉じた枠は「まだ見えません」の表示）、「次のヒント」（全部開いたら消す）、四択（ボタン。44px 以上）、「スキップ」。回答後は結果（正解/不正解/スキップを**文字で**、その問の点）、正解の名前・ポジション・全枠、ウィキのみの注記（該当時）、「次の問題へ」（最後は「結果を見る」）。回答したらフォーカスを結果の見出しか「次の問題へ」に移し、`aria-live="polite"` の領域で読み上げさせる。枠は `<ol>` で、開いた/閉じたを視覚と読み上げの両方で伝える。
3. **結果:** 合計点、正解数、各問の結果一覧、シェア文のプレビューとシェアのボタン、もう一度遊ぶ。偏差値は Q4 で足す（Q3 では場所だけ空けない。何も出さない）。

読み込みの失敗（JSON が取れない・壊れている）は、画面に日本語で理由を出し、「はじめる」を無効にする。`aria-busy` で読み込み中を示す。

**計測（Q3 では 2 種類だけ。`runId` はここで導入する）:** `window.SangaQuizEvents` が**あるときだけ**呼ぶ（無ければ何もしない。例外を出さない）。識別子 `quiz` は定数 1 か所（`career-quiz`、仮。名前が決まったら `ALLOWED_QUIZZES` と合わせて変える）。

- **`runId`:** ページを開いたときの値は **1**。最初の「はじめる」では増やさない。「もう一度遊ぶ」を押すたびに 1 増やす。**常に 1 以上 10000 未満。** 10000 は 2026-12-05 の確かめの行用に予約してあり、集計の SQL は `double2 < 10000`（および `double4 < 10000`）でこの行を除いている。ヘルパーと Worker の上限は `MAX_RUN_ID`（10000）までを許すが、Q3 は 10000 を付けない。万一 9999 の次に行きそうなら、それ以上増やさず、その回は送らない。メモリ上の変数だけ（`localStorage` / `sessionStorage` / Cookie に書かない）。core は持たない（ページが持つ）。リロードしたらまた 1。多くの人が同じ `1` を送るので、人を追う ID にはならない（Kou、14:35。仕様 §7）。
- `quiz_answered`（**`v: 1` のまま**。Worker はデプロイ済み。版は上げない）: 1 問が終わったとき（正解・不正解・スキップのどれでも）に 1 回。欄は `quiz`、`runId`（必須）、`q`（何問目、1 始まり）、`result`（`correct` / `incorrect` / `skip`）、`difficulty`（任意。`easy` / `normal` / `hard` / `mixed`。**`quiz_finished` と同じ 4 値**）。**今のチームでは `difficulty` を送らない。** OB・全員では、むずかしいが選べない「学生時代のみ」でも、選んだ値（`easy` / `normal` / `mixed`）を送る。
- ヘルパーの重複除外キーは **`quiz` + `runId` + `q`**（メモリ上の `Set` だけ。同じ回の同じ問は 1 回。**「もう一度遊ぶ」のあとの 1 問目は、`runId` が違うので送る**）。答え直しや二重押しの水増しを防ぐ。
- `quiz_share_clicked`: シェアボタンを押したとき。`target` は `x` / `line` / `copy` / `native`。`runId` は付けない。
- 本番ホスト以外と `ENDPOINT` が空のあいだは、ヘルパーが何も送らない（PR2 の設計）。main の `ENDPOINT` は `https://sanga-quiz-events.koteikara.workers.dev/`（末尾スラッシュあり）。**空に戻さない。Q3 でこのファイルを触らない。** ページ側で `location` を見て送り分けない。識別子 `career-quiz` と `MAX_QUESTION`（100）は仮のまま（変えない）。
- 送らないもの: 選手の名前・ID、何枠目で当てたか・枠の数・点数（`quiz_answered` には欄が無い。点数は Q4 の `quiz_finished`）、ヒントのモード・対象。

**privacy.html（Q3）:** 節「1-2. クイズの回答の集計」を、Q3 のページをサイトへ出したあとの動きに合わせて直す。消す（または現状に書き換える）のは、次の「準備中」の言い回しである。

- 本文:「クイズのページは準備中です。公開するまで、この記録は行いません。」
- 一覧の表:「クイズのページ（本番のみ。公開するまで記録しません）」

残すもの: 何を記録するかの箇条書き、本番ホストのときだけ動くこと、人を特定しないこと。Q3 で動くのは `quiz_answered` と `quiz_share_clicked` だけ（`quiz_finished` の項目は Q4 で足す）。入口・sitemap には載せないが、URL を開けば本番では記録されることが、既存の文と矛盾しないようにする。文面は現行の 1-2 節の残りに合わせ、新しい種類のデータを足さない。差し替え前後を PR 本文に書く。

`［未定` は、いまの privacy.html には残っていない。最終更新日は、**サイトの本番デプロイ日**（Asia/Tokyo）に合わせる（#434 の手順。コメントのとおり。`［未定` を書いて仮置きしない。残ると `check:static` が落ちる）。マージしただけでは本番の privacy は変わらない。デプロイは Kou の OK のあと。

**静的検査（Q3）:** `tools/check-static-assets.mjs` に `checkHtmlReferences("career-quiz.html", ["assets/topbar.css", "assets/career-quiz.css", "assets/career-quiz-core.js", "assets/career-quiz.js", "assets/quiz-events.js", "assets/analytics.js", "data-site-link=\"contact-form\"", "privacy.html", "index.html"])` を足す。Google のスクリプト・埋め込みが無い検査（PR1）が、このページにも効くこと（フォントの CDN も含め、Google Fonts の URL が無いこと）。

### 5.4 計測の続きと偏差値（Q4。`finished()` は #436 でヘルパーと Worker に入済み）

**送る:** 1 回（問数分）を遊び終えて結果画面を出したとき、`quiz_finished` を**1 回だけ**。途中でやめたとき、リロードしたときは送らない。「もう一度遊ぶ」で新しい回を始めたら別の 1 回。

| 欄 | 型・値 |
| --- | --- |
| `v` | `2` |
| `quiz` | `career-quiz` |
| `score` | 0〜100 の整数（合計点） |
| `correct` | 正解数 |
| `total` | 問数（10 未満の設定もある） |
| `mode` | `school` / `pro` |
| `target` | `current` / `ob` / `all` |
| `difficulty` | `easy` / `normal` / `hard` / `mixed`。**難易度のある設定のときだけ**（今のチームでは送らない。OB・全員の「学生時代のみ」でも選んだ値を送る。「指定なし（混ぜる）」は `mixed`） |
| `runId` | 整数。§5.3 と同じメモリ上の連番（その回に付けた値、**1 以上 10000 未満**）。**本文に入れる**（必須） |

名前・選手 ID・どの問を何枠で当てたか、Cookie など個人を追うものは送らない。ヘルパー側の API は付録 A（`SangaQuizEvents.finished({ quiz, score, correct, total, mode, target, difficulty, runId })`）。`runId` は本文に入れ、同じ `runId` の `finished` はメモリ上の `Set` で 1 回だけにする。保存しない。

**統計ファイル `public/data/career-quiz-stats.json`（Q4 で新規。初期は集計なし）:**

```json
{
  "version": 1,
  "generated": null,
  "period": null,
  "sdType": "population",
  "settings": []
}
```

集計が入ったときの形（検査はこの形を許す。値の作り方は後続・Kou の OK のあと）:

```json
{
  "version": 1,
  "generated": "2026-12-20",
  "period": { "from": "2026-09-22", "to": "2026-12-20" },
  "sdType": "population",
  "settings": [
    { "mode": "school", "target": "ob", "difficulty": "normal", "n": 142, "mean": 61.4, "sd": 17.2 },
    { "mode": "school", "target": "ob", "difficulty": "mixed", "n": 210, "mean": 58.1, "sd": 18.0 }
  ]
}
```

- `settings[]` の `(mode, target, difficulty)` は §5.2 の **16 通り**のどれかで、重複しない。`difficulty` は今のチームでは `null`、OB・全員では `easy` / `normal` / `hard` / `mixed`（学生時代のみに `hard` は無い）。`mixed` の行は、「指定なし（混ぜる）」で遊んだ回だけを集計する（やさしい・ふつう・むずかしいの行を足し合わせたものではない）。`n` は 0 以上の整数、`mean` は 0〜100、`sd` は 0 以上の有限の数（**母集団の標準偏差**。N 件のとき `sqrt(Σ(x−mean)² / N)`。N=1 なら 0）。`sdType` は `"population"` で固定（空の初期ファイルでも置く）。`period` は初期の空ファイルでは `null`、集計が入ったときは `{from, to}`（`YYYY-MM-DD`）。**期間は直近 90 日**（`to` は集計日、`from` は `to` の 89 日前。両端を含む 90 日間）。`total` が 10 未満の回は集計に入れない前提（Worker 側の行には残る）。
- **検査（`tools/validate-career-quiz.js` に足す）:** 上の形、`generated` が `null` か日付、`sdType` が `"population"`、16 通り以外・重複・非有限値・`n` が整数でないもの・学生時代のみ×`hard` はエラー。空の初期ファイル（`settings: []`、`period: null`）は通す。
- **これを作るだけにする。** ファイルを更新する仕組み（Analytics Engine の SQL を読むスクリプト、トークンの扱い、GitHub Actions、Cloudflare Cron、手元スクリプト）は**作らない・置かない・有効にしない**。期間（直近 90 日）と標準偏差（母集団）は決まっているので、後続の指示書にこの定義を書く。更新は仕様どおり 1 日 1 回を想定する。
- **表示（結果画面）:** `data/career-quiz-stats.json` を結果画面を出すとき（または設定画面を出すとき）に取得する。偏差値は、遊んだ回の `total === 10` かつ、その設定の `(mode, target, difficulty)` の項目があり、`CareerQuizCore.deviation()` が `null` でないときだけ、「偏差値 58（同じ設定で遊んだ 142 回との比較）」のように出す。出さないときは何も書かない（「集計中」などの文を出さなくてよい）。取得できない・壊れている・形が違うときも**何も出さず、ゲームを止めない**。キャッシュに頼って古い数字を出し続けないよう、既存の `data/*.json` の読み方と `?v=` の扱い（`tools/asset-versions.mjs`）に合わせる。
- **privacy.html（Q4）:** `quiz_finished` が動くので、記録する項目に「1 回の合計点・正解数・問数・ヒントのモード（学生時代のみ／プロも含む）・対象（今のチーム／OB／全員）・難易度（指定なしを含む）、ページを開いてからの回の番号（保存しない一時的な番号で、人を特定しない）」を足す。「その点数は設定ごとに、直近 90 日分を集計し、人数・平均・ばらつき（母集団の標準偏差）の数字だけを公開する」旨を足す。ほか（Cookie・ID・IP などを記録しない、記録は 3 か月で消える等）は PR2 の文のまま。［ ］は埋めない。Analytics Engine の保持（3 か月）は、直近 90 日の集計より短い期間にはならない。
- 偏りの対策（同じ人の連続プレイ・自動の送信）は v1 ではしない。

### 5.5 すでに入っている値（Q3 では変えない）

以前の宿題は、次のとおり埋まっている。空に戻さない。仮の値に差し替えない。新しい空欄を作らない。

| 項目 | 現状（main `438ed20`） | Q3 での扱い |
| --- | --- | --- |
| Google フォームの URL | `tools/site-links.json` の `contactFormUrl` に入っている（#434。本番に出ている） | `data-site-link="contact-form"` で参照するだけ。値を触らない |
| privacy.html の最終更新日 | `2026年12月5日`。`［未定` は無い | ページを変えたら、サイトの本番デプロイ日（Asia/Tokyo）に合わせる。`［未定` で仮置きしない |
| Worker の URL（`ENDPOINT`） | `public/assets/quiz-events.js` が `https://sanga-quiz-events.koteikara.workers.dev/`（#436、デプロイ済み） | このファイルを触らない。識別子 `career-quiz` と `MAX_QUESTION` 100、`MAX_RUN_ID` 10000 も仮のまま据え置く |

まだ Kou の判断が要るのは、名前（仮称のままか）、入口への掲載、集計の自動化だけである。Q3 では扱わない。

---

## 6. ファイルの一覧

| ファイル | PR | 新規/変更 |
| --- | --- | --- |
| `public/data/career-quiz.json` | Q1（#435・#437 済み） | 既存。Q3 では触らない |
| `tools/validate-career-quiz.js` | Q1（#435・#437 の学校名検査済み。Q4 で統計の検査を足す） | 既存。Q3 では弱めない |
| `public/assets/career-quiz-core.js` | Q2（#437 で表示名「やさしい」） | 既存。Q3 では触らない（ページから読むだけ） |
| `tools/check-career-quiz-core.mjs` | Q2 | 既存 |
| `public/career-quiz.html`、`public/assets/career-quiz.js`、`public/assets/career-quiz.css` | Q3 | 新規 |
| `docs/design/career-sanga-DESIGN.md` | Q3 | 新規（添付原稿のコピー。見た目の正本） |
| `public/assets/fonts/`（Shippori Mincho・JetBrains Mono の woff2 と各 `OFL.txt`） | Q3 | 新規（DESIGN.md が指定した場合。CDN は使わない） |
| `public/privacy.html` | Q3・Q4 | 変更（Q3 は「準備中」の言い回しと、デプロイ日の最終更新日。`quiz_finished` の項目は Q4） |
| `tools/check-static-assets.mjs` | Q3 | 変更（1 行追加） |
| `public/data/career-quiz-stats.json` | Q4 | 新規（初期は集計なし） |
| `package.json` | Q1・Q2 | 既存（`check:data` / `check:career-quiz` は `check:static` から呼ばれる）。Q3 では触らなくてよい |
| `docs/career-quiz.md` | Q1〜Q4 | 既存。Q3 で状態・ページ・見た目の正本を更新 |
| `docs/project-structure.md`、`docs/site-index.md`、`docs/source-and-license.md`、`AGENTS.md`（引き先の表に 1 行）、`PROJECT_CONTEXT.md` | 該当 PR | 変更 |
| `docs/dom-inventory.md` | Q3 | `npm run docs:dom-inventory` で生成（手で直さない） |
| `docs/ai/screenshots/2026-12-xx-career-quiz-q3/`、`…-q4/` | Q3・Q4 | 新規（画面の確認用。§7） |

`docs/career-quiz.md` に書くこと（`docs/documentation-policy.md` の「現行文書に必要な内容」）: 目的と範囲、状態（名前は仮称、入口・sitemap・OGP 未掲載、集計の自動化は Kou の OK 待ち）、見た目の正本（`docs/design/career-sanga-DESIGN.md`、方向 B。Q3 で書く）、正本（`career-quiz.json`、`career-quiz-stats.json`）、スキーマ（`proWikiOnly` を含む）と出題条件・人数、設定と難易度（16 通り、`mixed`）、得点、計測（v1 と v2 の欄）、統計の形（直近 90 日、母集団の標準偏差、`sdType: "population"`）、検査コマンド、保留事項（名前、入口掲載、集計の自動化、Cloudflare 側の設定は Kou）、関連文書、確認日。名前を変えるときに触る場所の一覧（`career-quiz.html` の title と見出し、`career-quiz.js` の名前定数とハッシュタグ、`ALLOWED_QUIZZES`、privacy、docs）も書く。**数値は検査コマンドの出力で確認したものだけ**を、確認日と一緒に書く。

---

## 7. 終わったかの確かめ方

### 7.1 手元の検査（PR ごと）

```bash
git fetch origin && git status          # 最新 main から分岐しているか
npm ci 2>/dev/null || true              # 依存は無いので失敗してもよい
npm run check:static                    # 全部通る（Q3 以降は contactFormUrl が空ならわざと赤。その理由をPR本文に）
npm run check:squad                     # 既存が壊れていない
git diff --check
git diff --stat origin/main             # 触ってよいファイルだけ（§0）
rg -n "players\.json|assets/(players|logos|thumbs|squad)/" public/career-quiz.html public/assets/career-quiz*.js public/assets/career-quiz.css   # Q3 以降: 出ない
rg -n "localStorage|sessionStorage|indexedDB|document\.cookie" public/assets/career-quiz*.js                                                      # Q2 以降: 出ない
rg -n "https?://" public/data/career-quiz.json                                                                                                    # 出ない
```

- Q1: 検査に**わざと壊したデータで落ちること**を確かめる（コミットしない）: URL を 1 つ混ぜる、`eligible` を 1 つ反転、ヒントに答えの名前を入れる、`id` を重複、未知のキーを足す、`proWikiOnly` に範囲外・重複・非昇順、`official` なのに `proWikiOnly` がある、`official_and_wiki` なのにキーが無い／全部の位置が入っている、`wiki` なのに一部の位置だけ。それぞれのメッセージを PR 本文に書く。付録 B の人数（`proWikiOnly` の内訳を含む）と**検査の出力が一致**していること。生成時の CSV 突き合わせで、わざと 1 行だけ表記をずらすと失敗することも（コミットしない）。
- Q2: テスト（`node:test`）で最低限、次を固定する。
  - 得点表（§5.2 の値）、整数演算の切り上げ。
  - 枠: 空の学校段は枠も出ない。ラベルが詰まらない。`pro` モードで `→` 分割・空要素除去・`京都` と `（期限付き）` が残る。`school` モードにはプロ枠が出ない。
  - ウィキのみの注記: 開いた学校枠が `wikiOnly` なら出す。ウィキのみの段がまだ閉じていれば出さない（発表でその枠を見せても出さない）。学生時代のみで、プロ経歴だけがウィキの選手は出さない。プロ枠は位置 `i` が `proWikiOnly` にあるときだけ出す（例: `proWikiOnly: [1]` でプロ1だけ開いているときは出さない。プロ2を開いたら出す）。`proWikiOnly` が無い選手のプロ枠だけでは出さない。
  - 16 通りの設定とプール人数（付録 B と一致。Q1 の JSON があればそれで、なければ作り物で）。今のチームに難易度が無い。`mixed` の人数が、同じモード・対象のやさしい・ふつう（とむずかしい）の合計と一致する。
  - 四択: 3 人が同じプール、同じポジション優先、足りないとき同プール全体から足す、正解と同名・選択肢内の同名が無い、乱数を固定して再現できる。1 回のプレイで同じ `id` が 2 度出ない。同じ `name`（パウリーニョ M201 / M398）は**正解として** 2 度出ない（別の問の不正解として出ることは防がなくてよい）。名前に区別のラベルが付かない。プールが 10 人未満・4 人未満の扱い。
  - 偏差値: `n=99` → `null`、`n=100` かつ `total === 10` → 数、`sd=0` → `null`、`total !== 10` または `total` なし → `null`、四捨五入。表示関数は渡された `sd` を使い、標本補正を掛けない。
  - シェア文の形（10 問・9 問、🟢🔴 の数）。今のチームは難易度なし（`学生時代のみ・今のチーム`）。`mixed` は 3 行目が `…・混ぜる` で、「指定なし（混ぜる）」はシェア文に出ない。ふつうは `…・ふつう`。`difficultyOptions()` / `settingLabel()` のラベルは「指定なし（混ぜる）」のまま。
- Q3: `tools/check-static-assets.mjs` の参照検査が通る。ブラウザの手動確認（§7.2）。計測は `sendBeacon` を差し替え、1 回目の `runId` が 1、`quiz_answered` に `runId` があること、「もう一度遊ぶ」のあと `runId` が 2 で q=1 が再送されること、今のチームでは `difficulty` が無いこと、学生時代のみ＋OB では選んだ `difficulty`（`mixed` を含む）があること。
- Q4: `finished` の送信は **回に 1 回**（リロード・戻る・結果画面の再描画で増えない。Playwright で `navigator.sendBeacon` を差し替え、本番ホストを装った場合に回数と本文を確かめる）。本文にその回の `runId` がある。「もう一度遊ぶ」の 2 回目は `runId` が 2 で、`quiz_answered` の 1 問目も送られる。`difficulty` は今のチームでは無く、指定なしでは `"mixed"`。学生時代のみ＋OB/全員でも選んだ `difficulty` を送る。stats の検査（形・16 通り・`sdType`・`mixed`・重複・非有限値・学生時代のみ×`hard` を落とす）。

### 7.2 画面の確認（Q3・Q4）

ローカルで `python3 -m http.server -d public 8000` を立て、Playwright（この環境では `/opt/node22/lib/node_modules/playwright` など、`tools/check-production-pages.mjs` の `PLAYWRIGHT_PATHS` と同じ探し方）で次を確かめる。**幅 1366 と幅 390 の両方**。

- 設定画面: 非公式の一文、データの考え方、お問い合わせとプライバシーのリンクが見える。今のチームを選ぶと難易度が消え、OB を選ぶと「やさしい」「ふつう」「指定なし（混ぜる）」が出る。学生時代のみ＋OB/全員では「むずかしい」が無く、プロも含むでは「むずかしい」と「指定なし（混ぜる）」の両方がある。初期値は「ふつう」。`mixed` の人数表示が、同じモード・対象の合計になっている。
- 出題: 枠のラベルが並び、1 枠目だけ開いている。「次のヒント」で古い順に開く。全部開くとボタンが消える。見た目は DESIGN.md の資料カード（タブのラベルが見える。閉じた枠は「まだ見えません」と伏せ線）。
- **break-ui（幅 1366 と 390 の両方。横スクロール・重なり・切れが無いこと）:**
  - 枠が 1 つだけの選手: その枠だけ開き、「次のヒント」が出ない。
  - 枠が 7 つ以上の選手、および **枠の多い選手**（`pro` モードで 10 枠以上。例: 奥川雅也 M306）。
  - 長い選手名が四択・結果の一覧ではみ出さない（折り返す）。
  - 難易度「指定なし（混ぜる）」で最後まで遊べる。
- 回答: 正解・不正解・スキップのそれぞれ。正解の発表に名前・ポジション・全枠。ウィキのみの注記は、開いた学校枠または開いたプロ枠（`proWikiOnly`）にウィキのみがあるときだけ出て、出題中には出ない。`official_and_wiki` の選手で、公式のプロ枠だけ開いているあいだは出さず、ウィキのプロ枠を開いたら出す。開けていないウィキのみの枠を発表で見せても注記は出ない。パウリーニョに区別のラベルが付いていない。
- 結果: 点数・正解数・各問の正誤は**文字でも**分かる（画面を色や絵文字だけにしない。シェア文の 🟢🔴 は仕様どおりでよい）。シェア文（URL 付き。指定なしのときは **「混ぜる」**。画面の難易度ラベルは「指定なし（混ぜる）」のまま）、ボタン。もう一度遊ぶ。Q3 では偏差値を出さない。計測: 「もう一度遊ぶ」のあとも `quiz_answered` が新しい `runId` で送られる（`sendBeacon` を差し替えて確認）。
- **DESIGN.md との自己点検（Q3・Q4）:** `docs/design/career-sanga-DESIGN.md` 末尾のチェックリストを項目ごとに埋め、上のスクリーンショットと照合する。公式紫 `#72246C`・金が主役・アクセントでないこと（ページ地の紫は 21:00 の例外。ボタンやタブには使わない）、見出しは明朝・数字は Mono・本文はゴシックであること、入場に ease-in を使っていないこと、自己ホストフォントに `OFL.txt` があること（使った場合）を含む。スクリーンショットでは、紫の地に直接置く文字（タイトル、パネル外の見出し、フッター、リンク）のコントラスト（本文 4.5:1、大きい文字 3:1）と、紙のカード・設定面・結果が紫の地の上で 1366 / 390 の両方で資料として読めることも確認する。WebGL の星雲を新たに入れていないこと。PR 本文に結果を書く。
- キーボードだけで設定→10 問→結果まで行ける。フォーカス表示が見える。読み上げ領域に結果が入る（DOM で `aria-live` を確認）。設定がダイアログなら、フォーカスが中に閉じ、Esc で閉じ、閉じたあと元の操作に戻る。
- `prefers-reduced-motion: reduce` で、カードの動きとページ地のブロブアニメが止まる。
- 開発者ツールのコンソールに赤いエラーが無い。ネットワークに外部ドメインへの通信が無い（シェアのリンクを押す前）。`localStorage` / Cookie が作られていない（`page.evaluate`／`context.cookies()` で確認）。
- Q4: Playwright の `page.route` で `data/career-quiz-stats.json` を作り物に差し替え、(a) `n=150` で偏差値が出る、(b) `n=99`、(c) `sd=0`、(d) 404、(e) 壊れた JSON、(f) その設定の項目が無い、(g) 問数 10 未満の回、の各場合に、(a) だけ数字が出て、ほかは何も出ず、ゲームは最後まで進む。**作り物の stats をリポジトリにコミットしない。**
- 既存ページが変わっていない: `index.html`、`squad.html` を開いて今までどおり（差分が無いことを `git diff` でも確認）。

### 7.3 スクリーンショットと PR 本文

- 画像は `docs/ai/screenshots/2026-12-xx-career-quiz-q3/` のように、PR のブランチにコミットする（#428 の `docs/ai/screenshots/2026-12-03-community-tools/` の前例どおり）。ファイル名は中身が分かるもの。必須の例: `settings-1366.png`、`settings-390.png`、`question-390.png`、`question-1box-390.png`、`question-7plus-390.png`（または `question-many-390.png` で 10 枠以上）、`question-longname-390.png`、`answer-390.png`、`result-1366.png`、`result-390.png`。1366 は設定・出題・結果を最低限。Q4 は偏差値あり・なしを足す。
- **PR 本文では `https://raw.githubusercontent.com/koteikara/Sanga/<コミットSHA>/docs/ai/screenshots/<フォルダ>/<ファイル>` の形で埋め込む**（`<SHA>` は画像を含むコミット。`blob/…?raw=true` は使わない）。幅 1366 と 390 を、設定・出題（枠 1、枠 7 以上または 10 以上、長い名前を含む）・回答後・結果（Q4 は偏差値あり・なし）の分だけ。
- 画像にデータの内部メモが写り込まないこと。選手の写真・エンブレムが無いこと。

### 7.4 PR 本文に書くこと（日本語、PR ごと）

1. 何を変えたか（1〜3 行）と、この PR が §4 のどれか。
2. 触ったファイルの一覧と、**触っていないもの**（`index.html`、`tools.json`、`PAGES`、sitemap、workflow、既存ページ）。
3. 文書の更新（どれを、なぜ。更新しないものは理由）。
4. 検査の結果（コマンドと結果。赤のものは理由）。画面の確認の結果（§7.2 の項目ごとに「問題なし」または問題の内容）。DESIGN.md 自己点検の結果。スクリーンショット。
5. **デフォルトで進めた項目**（付録 C のうち、その PR に関わるもの）と、Kou が決めてほしいこと。
6. まだ空の宿題があれば書く。フォーム URL・privacy の `［未定`・workers.dev は、main `438ed20` では埋まっている（空なら報告する）。サイトの本番デプロイは Kou の OK 待ちであること。
7. 「マージ・Ready・デプロイはしていません。Kou の確認待ちです」。

### 7.5 チェックリスト（PR 本文の末尾に貼って埋める）

- [ ] Draft のまま。マージ・Ready・デプロイをしていない
- [ ] `npm run check:static` と `npm run check:squad` の結果を書いた（赤は理由つき）
- [ ] 外部依存・外部スクリプト・画像・CDN のフォントを足していない。自己ホストの OFL フォントを足したときは、DESIGN.md 指定の 2 系統だけであり、各 `OFL.txt` と `docs/source-and-license.md` の追記がある（Q3）
- [ ] Q3 で `docs/design/career-sanga-DESIGN.md` を入れ、画面がそれに従っている。自己点検リストを PR 本文に埋めた
- [ ] break-ui（長い名前、枠 1、枠 7 以上、指定なし）を 1366 と 390 で確認し、スクリーンショットに含めた（Q3）
- [ ] 写真・エンブレム・公式の文章・出典 URL・内部メモが、JSON・HTML・PR 本文のどこにも無い
- [ ] Cookie・Storage・ID を使っていない（コードと実機で確認）
- [ ] 選べる設定は 16 通り。今のチームに難易度が出ない。OB・全員に「指定なし（混ぜる）」がある。学生時代のみに「むずかしい」が無い
- [ ] 得点表がテストで固定されている（4 枠 = 10, 8, 5, 3）
- [ ] 計測は仕様の欄だけ。個人を追う情報なし。`quiz_answered` は `v: 1` のまま `runId` を付ける（**1 始まり、10000 未満**。10000 は確かめ用）。重複除外は `quiz`+`runId`+`q`。「もう一度遊ぶ」の 2 回目も送る。`difficulty` は難易度のある設定のときだけ（4 値。指定なしは `mixed`。今のチームでは送らない。学生時代のみでも選んだ値を送る）。`quiz_finished` にも同じ `runId` を入れる（Q4）。`quiz-events.js` の `ENDPOINT` は触っていない
- [ ] ウィキのみの注記は、開いた学校枠または開いたプロ枠（`proWikiOnly`）にウィキのみがあるときだけ（選手単位ではない。`official_and_wiki` も位置で判定）
- [ ] 生成時に `pro-clubs.csv` と `career-list` のプロ順を突き合わせ、不一致 0 件を PR 本文に書いた（Q1）
- [ ] 偏差値は n<100・sd=0・取得失敗で出ず、ゲームが止まらない（Q4）。集計の定義は直近 90 日・母集団 SD（自動化は作っていない）
- [ ] 集計を更新する仕組み（スクリプト・Actions・トークン）を作っていない
- [ ] 390px と 1366px のスクリーンショット（raw.githubusercontent.com/<owner>/<repo>/<sha>/<path>）を本文に埋めた
- [ ] 文書を同じ PR で更新した（`docs/career-quiz.md`、Q3 は `docs/design/career-sanga-DESIGN.md` とライセンス追記を含む）
- [ ] 既存ページ・`index.html`・`tools.json`・sitemap・`PAGES`・`career-quiz.json`・`career-quiz-core.js` を変えていない（`git diff --stat` で確認）
- [ ] Q3 で privacy の「準備中」を直し、`［未定` を残していない。最終更新日はサイトの本番デプロイ日（デプロイ前の PR では、その旨を本文に書いた）
- [ ] マージ・Ready・サイトの本番デプロイをしていない（デプロイは Kou の OK のあと）
- [ ] 難易度の表示は「やさしい」。並びは A（やさしいが先頭）のまま

---

## 8. 止まる条件と、聞くこと

**止まって報告する（続行しない）:**

- CSV が見つからない（`career-list-297.csv` または `pro-clubs.csv`）、297 行・19 列でない、列名が違う、出題可否の件数が付録 B と一致しない、または `pro-clubs` と `career-list` のプロ順・件数・出典区分が一致しない（規則を勝手に変えて合わせない。差を報告する）。
- 手元の起点が古い、または `main` に `tools/site-links.json`・`public/privacy.html`・`public/assets/quiz-events.js`（`ENDPOINT` と `finished`）のどれかが無い。Q3 開始時点の tip（`438ed20`）では揃っている。Q4 では `finished` が無いとき（#436 以降の main ではある）。
- 実装のために、ワークフローの変更・外部依存（§0 の自己ホスト OFL フォント例外を除く）・外部サービスの利用・Cookie/Storage の利用が要ると分かった。CDN の Web フォントが要ると判断した場合も止まる。
- 集計の更新（SQL の読み取り、トークン、定期実行）をしないと動かない設計になった。
- 公開 JSON に、CSV の内部メモ（確認状況・出典など）が混ざらないと作れない。
- 仕様と本書が食い違い、どちらでも読める。
- 検査が既存のものと衝突して直せない（既存の検査を弱めて通さない）。

**止まらずに付録 C の既定で進めてよいもの**は、PR 本文に書く。

**Kou への質問（PR 本文に書くだけ。実装は止めない）:** 付録 C に残った項目、名前（仮称のままか）、入口掲載のタイミング。フォーム URL、privacy の `［未定`、workers.dev は埋まっているので、聞かなくてよい（空に戻っていたら報告する）。偏差値の期間（直近 90 日）と標準偏差（母集団）、難易度の並び A と表示名「やさしい」も決まっている。サイトの本番デプロイは、Q3 の確認が終わってから別に OK をもらう。

---

## 付録 A: `quiz_finished`（スキーマ v2）と v1 の `runId` / `mixed`（#436 で実装済み）

この付録は、**実装するための追加作業ではなく、入っているものの記録**である。#436（PR2）に、worker 指示書とこの付録の内容（`quiz_finished` v2、v1 への `runId` と `difficulty: mixed`）が入っており、2026-12-05 20:45 JST にデプロイ済みである。ヘルパー `public/assets/quiz-events.js` に `finished()` がある。**Q4 で Worker やヘルパーを作り直さない。** 結果画面から既存の `finished()` を呼ぶ。食い違ったら仕様（`career-sanga-quiz-spec.md` §7・§7.1）が正。承認: Kou（2026-12-05。14:35 JST に `runId` と `mixed` を追加）。

- `quiz_answered` / `quiz_share_clicked` は **`v: 1` のまま**（デプロイ済み。版は上げない）。`quiz_finished` は **`v: 2`**。1 つの `v` を全イベントで共通にしない（イベントごとに許す `v` を持つ）。
- `quiz_answered` の本文にも `runId` を足す（必須。許可リストに入れる。例は worker 指示書 §3-3）。
- 追加の本文（1 KB まで）:

```json
{ "v": 2, "event": "quiz_finished", "quiz": "career-quiz", "runId": 1, "score": 73, "correct": 8, "total": 10, "mode": "school", "target": "ob", "difficulty": "normal" }
```

| 欄 | 型 | 許す値 | 必須 |
| --- | --- | --- | --- |
| `v` | 数値 | `2` だけ | ○ |
| `event` | 文字列 | `quiz_finished` | ○ |
| `quiz` | 文字列 | `ALLOWED_QUIZZES` に含まれる（形は `^[a-z0-9-]{1,32}$`） | ○ |
| `score` | 整数 | 0〜100 | ○ |
| `correct` | 整数 | 0〜`total` | ○ |
| `total` | 整数 | 1〜`MAX_QUESTION` | ○ |
| `mode` | 文字列 | `school` / `pro` | ○ |
| `target` | 文字列 | `current` / `ob` / `all` | ○ |
| `difficulty` | 文字列 | `easy` / `normal` / `hard` / `mixed` | 任意（今のチームでは送らない。OB・全員の「学生時代のみ」でも選んだ値を送る。「指定なし（混ぜる）」は `mixed`） |
| `runId` | 整数 | 1〜`MAX_RUN_ID`（定数、既定 10000。コードに置く。wrangler の vars にはしない） | ○（必須） |

- 追加の整合チェック（だめなら 400、書かない）: `score ≤ 10 × total`、`correct ≤ score ≤ 10 × correct`（正解 1 問は最低 1 点・最高 10 点のため）。`runId` が無い・0・小数・文字列は捨てる。型違い（`"73"`、`73.5`）、表にない欄は捨てる（v1 と同じ）。
- Analytics Engine の行（v1 の列の意味を変えない。`blob4` = difficulty、`blob5` = 版は v1 と同じ位置。`runId` は空いている `double4` に足す）:

| 列 | `quiz_finished` |
| --- | --- |
| `index1` | `quiz` |
| `blob1` | `"quiz_finished"` |
| `blob2` | `quiz` |
| `blob3` | `mode` |
| `blob4` | `difficulty`（無ければ `""`） |
| `blob5` | `"v2"` |
| `blob6` | `target` |
| `double1` | `score` |
| `double2` | `correct` |
| `double3` | `total` |
| `double4` | `runId` |

- 送信ヘルパー `quiz-events.js` に `finished({ quiz, score, correct, total, mode, target, difficulty, runId })` を足す。値は Worker と同じ規則でヘルパー側でも確かめ、だめなら送らない（例外を投げない・`console` に出さない）。**`runId` は本文に入れる**（整数。人を追う ID ではない）。同じ `runId` の `finished` は**メモリ上の `Set` だけ**で 1 回に限り、保存しない。`answered` の重複除外は `quiz` + `runId` + `q`（worker 指示書 §3-5）。
- テスト: `schema.test.mjs` に v2 の正常系（`difficulty: "mixed"` と `runId` を含む）・境界（`score`=0/`total`、`correct`>`total`、`score`>10×`total`、`runId` 無し / `0` / `"1"` / `1.5`、`v:1` の `quiz_finished` は拒否、`v:2` の `quiz_answered` は拒否）と `toDataPoint()`（`double4 === runId`）。`quiz_answered`（v1）は `runId` 必須、`difficulty` に `mixed` を許す（許可リスト。v は 1 のまま。`blob5` は `"v1"`）。`check-quiz-events-client.mjs` に `finished` の送信条件（本番ホスト以外では送らない、本文に `runId` がある、同じ `runId` は 1 回、規則外は送らない、今のチーム相当では `difficulty` 無し、指定なしでは `mixed`）と、`answered` が同じ `quiz`+`runId`+`q` では 1 回、`runId` を変えると q=1 をもう一度送ること。
- privacy.html の計測の節: 「準備中」の一文は Q3 で直す（§5.3）。`quiz_finished` の記述は Q4 で足す（§5.4）。
- `docs/quiz-events.md` に v2 の欄、Analytics Engine の列の割り当て、「直近 90 日・`total = 10`・設定（`mode` × `target` × `difficulty`、`mixed` を含む）ごとに回数・平均・**母集団の標準偏差**（`stddev_pop` 相当。標本の `stddev_samp` は使わない）を出す SQL の例」を足す（読むだけ。実行する仕組みは作らない）。**Analytics Engine の保持は 3 か月**（privacy-draft の記載）。直近 90 日はこの保持の内側に収まる。全期間の統計は出さない（Kou 決定は直近 90 日）。

---

## 付録 B: 検証済みの件数（Cubo、2026-12-05 に `career-list-297.csv` を再計算。仕様 §4 と全項目一致）

- 297 人（今のチーム 42 / OB 255）。`master_id` は 297 件一意。`名前` は 296 種（**`パウリーニョ` が M201・M398 の 2 人**。どちらも OB・FW・プロの出題可・学校の出題可は両方 false。データには両方残す。表示の区別はせず、同じ回に2人を出さない）。ポジション: MF 100 / DF 97 / FW 69 / GK 31。
- 学校の欄が空でない人数: 小学 90 / 中学 153 / 高校 243 / 大学 105。プロ経歴が空でない人 274。`ウィキのみ欄` が `stages` の空の段を指す行は 0。
- 出題可（学校）194: やさしい 112 / ふつう 82。今のチーム 32（やさしい 28・ふつう 4）、OB 162（やさしい 84・ふつう 78）。
- 出題可（プロ）257: やさしい 101 / ふつう 129 / むずかしい 27。今のチーム 34（21・5・8）、OB 223（80・124・19）。
- 「プロが京都のみ」17。どちらにも出ない 21。両方に出る 175、学校のみ 19、プロのみ 82。
- 学校モードの枠の数 `N` は 2〜4。プロモードは 2〜22（分布: 5 枠 35 人、7 枠 34 人、6 枠 32 人、8 枠 30 人、…、22 枠 2 人）。
- 学校の出題可 194 のうち `wikiOnly` が空でない人 123。プロの出題可 257 の `proSource`: official 38 / official_and_wiki 64 / wiki 153 / wikidata 2。
- **`proWikiOnly` の検算**（Cubo、2026-12-05。`pro-clubs.csv` の `順` がある行 1,540 と `career-list-297.csv` を突合）:
  - プロ経歴がある 274 人は全員、`順` が重複なく `1..N`、`プロ経歴表記` の並びが「在籍チーム（プロ経歴）」と完全一致、`出典区分` は全行が `公式確定` / `ウィキのみ（出典未確認）` / `Wikidataのみ（出典未確認）` のいずれか（空・想定外は 0）。プロ経歴が空の 23 人に `順` のある行は無い。不一致 0 件。
  - Nova の主張どおり、`official_and_wiki`（公式＋ウィキ後半）の **64 人は全員**上の一致を満たす。64 人すべてに公式の枠とウィキの枠が両方あり（`proWikiOnly` の長さは 1〜7、全部でも空でもない）。非公式の枠は常に末尾側に連続している（公式のあとにウィキが続く。検算の観察であり、検査で「末尾であること」までは求めない）。64 人のプロ枠は合計 409、うちウィキのみの位置は 145。出典の内訳は、64 人全員が `公式確定` と `ウィキのみ（出典未確認）` の組み合わせ（この 64 人に `Wikidataのみ` は無い）。
  - ほかの区分（同じく 274 人の内訳）: `公式確定` 46 人は全員 `proWikiOnly` なし（うち京都のみ 8、出題可 38）。`ウィキのみ` 162 人は全員、全枠がウィキのみ（出題可 153、京都のみ 9）。`Wikidataのみ` 2 人（山崎理人 M131、上野優作 M159）は全枠が Wikidata のみ。
- 設定ごとのプール（今のチームは難易度なし。OB・全員の「指定なし（混ぜる）」はそのモード・対象の出題可の合計）:
  - 今×学校 32、今×プロ 34
  - OB×学校: やさしい 84・ふつう 78・指定なし 162
  - OB×プロ: やさしい 80・ふつう 124・むずかしい 19・指定なし 223
  - 全×学校: やさしい 112・ふつう 82・指定なし 194
  - 全×プロ: やさしい 101・ふつう 129・むずかしい 27・指定なし 257
  - 選べる設定は **16 通り**。**現データには 10 人未満・4 人未満になる選べる設定は無い**（コードは備える）。

## 付録 C: 仕様が決めていない点と、既定で進める項目（PR 本文に書く。Kou/Nova が変えるなら直す）

次は確定したので、ここでは扱わない（§3・§5 を正とする）: 偏差値は直近 90 日・母集団の標準偏差。パウリーニョは正解として同じ回に出さない・四択内の同名は並べない・区別のラベルは付けない。OB・全員に「指定なし（混ぜる）」（`mixed`）。ウィキのみの注記は開いた枠（学校の `wikiOnly` またはプロの `proWikiOnly`）にあるときだけ。`official_and_wiki` もプロ枠の位置で判定する（「プロ枠からは出さない」という既定は使わない）。配色は中立。見た目の方向は B「スカウティングファイル」（13:08 JST。`docs/design/career-sanga-DESIGN.md`）。ページ地はいまの入口と同じ背景（21:00 JST。紙はカード・設定・結果の面）。クラブの紫 `#72246C` は主役にしない。シェア文に URL を付ける。シェア文 3 行目は「ヒント・対象・難易度」、`mixed` はシェア文だけ「混ぜる」、今のチームは難易度を省く。`quiz_answered` の `difficulty` は 4 値（`mixed` を含む。今のチームでは送らない。学生時代のみでも選んだ値を送る）。`runId` はメモリ上の 1 始まり連番（**10000 未満**。10000 は確かめ用）で、`quiz_answered`（v1 のまま）と `quiz_finished` の両方に付け、重複除外は `quiz`+`runId`+`q`（14:35 JST）。難易度の表示は「やさしい」、並びは A。

1. **「対象全体から足す」**: 同じポジションが 3 人そろわないときの「対象全体」。→ 既定は**同じ設定のプール全体**（ポジション問わず）。297 人全体ではない。
2. **正解の発表で見せる枠**: 「出した経歴をまとめて見せる」。→ 既定は**その問の全枠**（開けなかった枠も。ただしウィキのみの注記は、開けなかった枠だけでは出さない）。
3. **偏差値を出す条件**: 仕様は「`total` で集計から除外」。自分の回が 10 問未満のとき。→ 既定は**自分の回も `total === 10` のときだけ表示**。
4. **名前の表示**: 仮称。→ 既定は画面に「（仮称）」を付けず「キャリアサンガ」。変えやすいよう定数と一覧（§6）を置く。
5. **`noindex`・canonical/OGP なし**: 仕様の「入口・sitemap・シェア画像は名前が固まってから」から。→ 既定は `noindex` ＋ `PAGES` に入れない。
6. **`career-quiz-core.js` を 1 本足す**: 仕様 §8 のファイル一覧に無い。→ DOM から独立させて Node でテストするために足す（PR 本文で理由を書く）。
