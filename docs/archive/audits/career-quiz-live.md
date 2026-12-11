> [!NOTE]
> この文書は公開中の Career Path SANGA を 2026-12-10 に点検したメモです（blocker・should-fix なし、nit 4件）。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/career-quiz.md`、`docs/design/career-sanga-DESIGN.md`
> 移動元: `/workspace/sanga/audits/career-quiz-live.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# 公開中の Career Path SANGA（サンガ選手の経歴クイズ）の点検

- 監査: Cubo の実行役（読むだけ。push・コメント・PR・マージ・デプロイ・Worker への POST は一切していない）
- 日時: 2026-12-10 14:10〜15:10 JST（Asia/Tokyo）
- 対象: 本番 https://sangasanga.stars.ne.jp/career-quiz.html（トップ https://sangasanga.stars.ne.jp/ からのリンクも確認）
- main: `dea5b92`（2026-12-10 13:36 JST。クイズの最後の変更は `ab47dd6` / PR #467、2026-12-07 11:18 JST マージ。本番 HTML の Last-Modified は 12-07 11:26 JST で #467 のデプロイと合う）
- 確かめ方: `git archive origin/main` を `/workspace/sanga/scratch/live-main` に展開して、本番と突き合わせた。Playwright（headless Chromium、`waitUntil: 'load'`）で本番を直接開き、390×844（タッチ、dpr2）・320×568・1280×800 を見た。
  - **計測は汚していない。** `navigator.sendBeacon` を差し替えて中身だけ記録し、`*.workers.dev` へは何も送っていない。Cloudflare の閲覧計測（`static.cloudflareinsights.com`）も遮断した。Worker には GET（405）と OPTIONS（204、CORS 応答）だけ。POST はしていない。
  - スクリプトと生の結果: `/workspace/sanga/scratch/live-audit/`（`play.js`、`a11y.js`、`pools.js`、`perfect.js`、`flow2.js`、`misc.js`、`*-out.json`、`play-*.json`）
- スクリーンショット: `/workspace/sanga/audits/career-quiz-live-shots/`

## 判定

**ブロッカーなし。直したほうがええ点（should-fix）もなし。細かい点（nit）が 4 つだけ（うち 1 つは「実機で一度見てほしい」だけ）。** 公開版は 12-05 の私の仕様（横のカルーセル・「次のヒント」ドック）からは作りが大きく変わっとる（縦の一覧・どの行からでも開ける）けど、動きは設計の文書（`docs/career-quiz.md`、`docs/design/career-sanga-DESIGN.md`）と一致していて、壊れたところは見つからなかった。

前回（pr438-r2）の保留は次のとおり:

| 前回 | 今回 |
| --- | --- |
| S1 のぞき幅（390 で 31px、320 で 23px） | **なくなった。** カルーセルごと廃止（縦の一覧）。決める必要なし |
| N1 `#play-live` に前の問の発表文が残る | **直っとる。** `beginQuestion()` が空にする（`career-quiz.js:435-438`）。実測: 答えたあとは文が入り、「次の問題へ」の直後は空 |
| N2 引っ込んだドックのフォーカスの輪が切れる | **該当なし**（`#hint-dock`・`#next-hint`・タブ行は DOM に無い）。新しい部品のフォーカスは別に確認、下の表 |
| N3 ヒントが滑り出すときの青灰色の四角 | **該当なし**（同上） |
| N4 フッターのリンクが Tab 順でカードとヒントの間に入る | **解消。** 出題中はフッターを隠す（`body.is-playing`）。出題中の Tab 順は 開ける行 → …（実測 `row-open#1`〜）|
| N5 320 幅で名前が長いとバーが上限を超える | 実データ最長 12 字（デューフエマニエル凛太朗）の名前を四択に入れて確認: 320 で 36.2%、390 で 24%。折り返し・はみ出しなし |
| N6 1366 でカルーセルの端が四角く切れる | 該当なし（カルーセル廃止。PC は 2 列） |

## 12-06 以降に何が変わったか（main の履歴から）

12-05 の作り直し（#432〜#438）のあと、`git log -- public/career-quiz* …` で 12-06〜12-07 に **#439〜#467 の約 20 本**が入っとる（12-08 以降の変更はなし）。ざっくり:

- **UX 改善リスト 24 項目**（#441・#443・#445）: 経歴を **縦の一覧**にして、開いた行だけ中身を出す。「次のヒント」ドック・タブ行・カルーセルを廃止。固定バーの上の段を 1 行に（リング 40px、合計点、「いま当てると N 点」、わからない）。四択はつまみで畳める。数字キー 1〜4。PC は左に経歴・右に固定バーの 2 列。設定の面を上から「遊び方 3 行 → いまの設定ではじめる → ヒント → 対象 → はじめる → データについて → 掲載選手の一覧」に。難易度をなくした。背景に入口と同じネビュラ。ボタンなどを紫に。
- **ヒントが 3 種類**（学生時代のみ／プロのみ／学生時代＋プロ）、**対象が年代 8 つ＋「2026/2027シーズンのチーム」＋「全員」**（#441 ほか）。30 通りの設定。
- **#450** 掲載選手の一覧で、いまの設定で出ない人に「出ません」。
- **#451・#452・#454** 経歴が空だった人の調べ直し、「枠が 2 つ以上」にゆるめた、プロ経歴が空の 3 人を補った。
- **#449** シェア文を組み直し（`＼ Career Path SANGA ／`・称号・🟣/❌・点）。画像のシェアも同じ。
- **#453・#455** 経歴の行・正誤・結果の動き（行が上から順に出る、正解は弾む、不正解は揺れる、結果の点の数え上げ）。動きを減らす設定では全部止まる。
- **#456** 経歴を**どの行からでも開ける**（点は開いた数だけで決まる）。**#457** 「次の問題へ」を答え合わせの札の横（上）へ。
- **#458** 称号を前向きな名前に（サンガの生き証人／紫の生き字引／紫の語り部／ゴール裏の仲間／紫の新星／伸びしろ無限大）。
- **#460** 入口ページのカードと sitemap に Career Path SANGA を足した。
- **#463・#464・#465** 選手のデータの追加・訂正（イスマイラの京都以降、加入内定の花城瑛汰・デューフエマニエル凛太朗、中谷勇介の小学・中学と柏の期限付き／完全移籍の分け）。選手は **315 人**（今 44／OB 271）。
- **#467（12-07、最後）** 京都の枠（京都 204 行・期限付き 8 行、191 人）を、公式クラブ史の年ごとの登録選手表と突き合わせて「公式で確かめた枠」にした。答え合わせの＊が付くプロの枠は 1,196 → 984。`proSource` は official 66／official_and_wiki 249／wiki 0。
- **#447・#448・#459・#462** 計測 Worker の GitHub Actions デプロイと、本番の文書。

## 本番と main が同じか（`curl` + `cmp`）

- 比べたもの: `career-quiz.html`、`index.html`、`privacy.html`、`sitemap.xml`、`robots.txt`、`assets/career-quiz.js`、`career-quiz-core.js`、`career-quiz-share-image.js`、`career-quiz.css`、`quiz-events.js`、`analytics.js`、`data/career-quiz.json`、`topbar.css`、`privacy.css`、`index.css`、`index-page.js`、OGP 画像 → **すべてバイト単位で一致**（OGP は 1200×630）。
- `?v=` の版（`career-quiz.css 1c5e8abf`、`topbar.css 2875c312`、`analytics.js 1c3ec795`、`quiz-events.js d2ac5e62`、`career-quiz-core.js 583d8dca`、`career-quiz-share-image.js e21387ff`、`career-quiz.js d032ab13`、`career-quiz.json 92c636c9`、`avatar.webp 8ef11115`、`index-nebula.js 56428a80`）はすべて main の HTML と同じ。`node tools/asset-versions.mjs --check`・`node tools/build-seo.mjs --check`・`node tools/check-career-quiz-fonts.mjs`・`node tools/check-career-quiz-core.mjs`（72 件）・Worker のテスト（23 件）・`tools/check-quiz-events-client.mjs`・`validate-career-quiz.js --expected-count 315` は main で全部通る。
- 圧縮・キャッシュ: JSON 174KB→gzip 32KB、JS 21KB、CSS 17KB（どれも gzip 済み、`max-age=604800` + `?v=`）。HTML は max-age なし（毎回確認）。

## 読み込み（390 / 1280）

- 通信失敗・コンソールのエラー・ページのエラー: **サイトの原因のものは 0**。出たのは、こちらが遮断した `static.cloudflareinsights.com/beacon.min.js` の `net::ERR_FAILED` と、headless の WebGL の性能の注意（ネビュラ。`GPU stall due to ReadPixels`）だけ。
- 4xx/5xx: なし。横スクロール: 設定・出題・結果の全場面で 0（390 / 320 / 1280）。
- トップページ（390 / 1280）のカード「Career Path SANGA」→ `career-quiz.html` へ移動できる。サムネは新しい UI（縦の一覧）の画像（`assets/thumbs/career-quiz.webp`）。`/workspace/sanga/audits/career-quiz-live-shots/390-top-page-card.png`。

## 通しで遊んだ結果（本番、合計 9 回 × 10 問 ＋ 満点の回 ＋ 動きを減らす回）

- 390: 学生時代のみ・全員／学生時代＋プロ・全員（共有はスタブ）／プロのみ・2026/2027シーズンのチーム／学生時代のみ・2010〜2014年／プロのみ・全員。320: 学生時代＋プロ・2015〜2019年。1280: 学生時代のみ・2026/2027シーズンのチーム／学生時代＋プロ・全員／プロのみ・2020〜2024年。さらに 390 で「全問 1 枠で正解」の回（100 点）と、動きを減らす設定で全部「わからない」の回。
- 毎問、次を機械で確かめた（`play.js`）:
  - 出題の最初: 開いている行は 1 つだけ（先頭）で、閉じた行の中身は DOM に出ていない（見える文字に漏れなし。候補の部分一致の誤検出は目で除外した）。四択は 4 人で重ならない。リングは `n/10`・`aria-valuenow=n-1`・`aria-valuetext="10問中n問目"`。フォーカスは出題の見出し。`#play-live` は空。
  - ヒント: ランダムな閉じた行を押すと、その行だけ開く。`aria-expanded="false"` のボタン→開く。「いま当てると N 点」は `floor((10(n−k+1)+n−1)/n)` と毎回一致。合計点は変わらない。読み上げ用の `開いた枠k/N` も一致。
  - 答え: 「正解／不正解／わからない」の札と、この問の点、合計点、「次の問題へ」（最後だけ「結果を見る」）、スキップが消える、四択が無効になる、正解の候補に「正解」の印。数字キー（1〜4）でも答えられる。フォーカスは答えの札。
  - 答え合わせの中身: 選手名・ポジション・国籍・京都の在籍年・経歴の各行（ラベル・文字・＊の有無・京都の強調）が **`career-quiz.json` と 1 行ずつ一致**（70 問以上）。開く前に答えた枠の数は 開かなかった枠の数と一致。
  - 結果: 点は合計と一致、称号は割合の帯（0・20・40・60・80・100%）どおり（36→紫の新星、100→サンガの生き証人、0→伸びしろ無限大）、正解数、10 行、シェア文は 8 行（`＼ Career Path SANGA ／`／副題／称号／🏆 点／印の列と（正解/問）／出題の設定／`#キャリアパスサンガ`／URL）。**選手の名前は入っていない**。X・LINE のリンクは文を URL エンコードしたものと一致（`https://x.com/intent/post?text=…`、`https://line.me/R/msg/text/?…`）。
  - 画像: 1200×630 の PNG（約 0.9MB）が作れる。ダイアログは名前つき・フォーカスは画像・Esc で閉じて「結果を画像でシェア」へ戻る。ネイティブ共有（スタブ）は `files` + `text`（`url` なし）で 1 回呼ばれる。ない端末は「画像を保存して X で投稿」→ ダウンロード + X の投稿画面（`window.open` は差し替えて記録、実際には開いていない）+「X の投稿画面が開かないときはこちら」。
  - 「同じ設定でもう一度」: 1 問目・0 点に戻る。「設定を変える」: 設定の面へ戻り、選んでいた設定は残り、フォーカスは「遊び方」の見出し。`runId` は 1→2 に増える。
  - 連打: 「わからない」・「次の問題へ」をダブルクリックしても 1 回分しか進まない・計測も 1 回だけ。
- 問題の数: 10 問（プール 4 人以上なら）。30 設定の人数表示と無効の判定は、`career-quiz.json` から私が別に数えた人数と **30 通りすべて一致**（学校 212／プロのみ 294／学生時代＋プロ 315、いまのチーム 34/34/44 など）。掲載選手の一覧の見出し「315人。この設定で出るのは212人」も合う。
- **満点（100 点）の回**: リングは満周（`414.69 414.69`）、画像のリングも満周、「サンガの生き証人」。`390-perfect-100-result-top.png`、`390-perfect-100-generated-image.png`。

## データの内部の整合（`career-quiz.json` 315 人。作り話はしていない）

- 全員に京都の枠（プロ）がある。`kyotoYears` の逆転・2026 超えなし。同名の選手なし。ポジションは MF／GK／DF／FW とその併記だけ。
- `eligible.schoolStages`・`eligible.pro`・`eligible.schoolAndPro` は、`stages` から数え直した値と全員一致。
- `group`（今／OB）と `kyotoYears.to` の食い違いが 6 人（麻田将吾・原大智・平戸太貴・グスタボ・バヘット・須貝英大は OB で在籍が 2026 まで、飯田陸斗は今で在籍が 2025 まで）。`public/data/players.json`（予想スカッドの選手）と突き合わせると、飯田陸斗は載っていて、ほかの 5 人は載っていない。つまり **`group` は予想スカッドと整合**（食い違いは「2026 年に離れた人」と「2026 年は登録がなかった人」で説明がつく）。誤りとは言わん。ただ、**加入内定の花城瑛汰・デューフエマニエル凛太朗は `players.json` にまだ無い**（クイズ側は「今」に入れてある。内定の扱いの違いで、設計どおりのはず）。
- `players.json` にあってクイズに無いのは「パーサ」「コトノ」（マスコットと思われる。確認はしていない）。

## 設定画面・出題・結果の見た目と使いやすさ

| 項目 | 結果 |
| --- | --- |
| タップの大きさ（390・320 とも） | 開ける行 44px、四択 52px、「わからない」44×101、「次の問題へ」44×113、開始ボタン 44px、ラジオ（ヒント）57px・（対象）44px 以上、折りたたみ 44px、フッターのリンク 44px、トップバー 44px。**「候補を隠す」だけ 36px**（N2） |
| コントラスト（文字を実測、390・320 とも） | 最低 **5.48**（行の「タップで開く」＝`#A8248C` on `#F8EAF4`）。ほかの小さい字も 5.7 以上（`--muted #565B75` on 白 6.67、on `#EEF0F8` 5.86、＊の色 6.92、正解の印 5.72）。トップバーの SANGA TOOLBOX（10.9px）は 9.5。**4.5 未満なし** |
| フォーカスの輪 | 行のボタン（白と濃い色の二重の輪）、四択（`outline: 3px solid #A8248C; offset 2px`）とも見える。切れなし（親の `overflow` は visible）。`390-focus-row-open.png`、`390-focus-choice.png` |
| キーボード | 出題の見出しから Tab で、開ける行が上から順に、そのあと「わからない」・四択へ。数字キー 1〜4 で答えられる。「候補を隠す」`aria-expanded` が切り替わる。モーダルは Esc で閉じて元のボタンへ戻る。（モーダルの最後のボタンから Tab でブラウザの外へ出るのは標準の `<dialog>` の動き） |
| 読み上げ | 行を開く: 「プロ1を開きました。浦和レッズ。いま当てると10点。1つ開くと−1点」。答える: 「わからない。この問は0点。答えは鈴木慎吾（MF/FW）。」。次の問の直後は空。結果: 「結果。…点。…問中…問正解。称号は…」。＊は `aria-hidden` ＋ 「（公式で確かめていない経歴）」 |
| 動きを減らす設定 | 行の出現アニメ 0（`animation: none`・opacity 1）、紫の板なし、結果へ即切り替え、フォーカスは「結果」の見出し |
| レイアウト | 320・390 とも横はみ出しなし。固定バーの高さは 320 で最大 36.8%、390 で 21.8〜24%。最長の名前（12 字）を入れても四択は折り返さない。PC（1280）は左に経歴・右に固定バーの 2 列、結果は 640px の列 |
| 設定の面 | 遊び方 3 行、いまの設定でそのまま始める、ヒント 3 択、対象 10 択（人数つき、4 人未満は無効＋理由）、データについて（折りたたみ）、掲載選手の一覧。`390-settings.png`、`1280-settings.png` |

スクショ（主なもの。390 / 320 / 1280）:

- 出題（12 枠の長い経歴、全部閉じた行と開いた行）: `390-r1-pro-all-q1-hints-open.png`、`320-r2-pro-era2015-q1-hints-open.png`、`1280-r1-school-current-q1-hints-open.png`
- 答え合わせ: `390-r1-school-all-q2-answered-不正解.png`、`390-r1-pro-all-q3-answered-正解.png`、`1280-r1-school-current-q3-answered-正解.png`
- 結果: `390-r1-school-all-result-top.png`、`1280-r1-school-current-result-top.png`、`390-perfect-100-result-top.png`
- シェアの画像とモーダル: `390-r1-school-all-generated-image.png`、`390-perfect-100-generated-image.png`、`390-r1-school-all-share-modal.png`、`1280-r1-school-current-share-modal.png`
- 長い名前: `320-longest-names-choices.png`、`390-longest-names-choices.png`
- 動きを減らす設定: `390-reduced-motion-result.png`、`390-choices-collapsed.png`、`390-privacy-quiz-events.png`

## 計測（Worker `sanga-quiz-events.koteikara.workers.dev`）

- 送るのは **`quiz_answered`（`v:1`、`quiz:"career-quiz"`、`runId`、`q`、`result`）と `quiz_share_clicked`（`target`: x／line／copy／native）だけ**。1 回（10 問）の通しで `quiz_answered` が 10 件、シェア操作ごとに 1 件。選手の名前・ID・枠の数・点・設定（ヒント・対象）は **送っていない**。`difficulty` も付かない（難易度をなくしたため）。`quiz_finished`（`quiz-events.js` に部品はある）は画面からは**呼ばれていない**。
- `runId` は「同じ設定でもう一度」「設定を変える」のたびに 1 ずつ増える（1→2 を確認）。同じ `quiz+runId+q` は 1 回しか送らない（連打で計測も 1 回）。ダウンロードは計測しない（設計どおり）。
- ブラウザには何も保存しない（Cookie・ストレージなし。URL も読み書きしない）。通信先は本番ホストのときだけ（`quiz-events.js` は `location.hostname === "sangasanga.stars.ne.jp"` でなければ何もしない）。
- Worker は生きとる（GET は 405、OPTIONS は 204 で `access-control-allow-origin: https://sangasanga.stars.ne.jp`・`allow-methods: POST`）。POST は送っていない。
- 参考（直す必要はない）: 設定（ヒント・対象）が計測に入っていないので、「どの設定が難しいか」の集計はできない。偏差値（`CareerQuizCore.deviation`）も画面で使われていない。必要になったら `quiz_finished` を配線して、プライバシーの 1-2 に書き足す（次の「プライバシー」の節のとおり、今の文面は今の送信内容と合っている）。

## プライバシー・OGP・サイトマップ

- 設定の「データについて」→「プライバシーポリシー」は `privacy.html#quiz-events` へ。そのセクション（1-2）の先頭にちゃんと着く（`top≈0`）。文面は上の「送るもの」と合う（何問目・結果・回の番号・シェアボタンの種類。Cookie・ID・IP・ブラウザ・国は記録しない。3 か月で消える。画像はブラウザの中で作って送らない）。最終更新日は「2026年12月6日」で、その後クイズの送信内容は変わっていないので古くはない。
- OGP: `og:title`／`og:description`／`og:image`（1200×630、`assets/ogp/career-quiz.jpg`）／`og:image:alt`／`og:url`／canonical／`twitter:card=summary_large_image`。`twitter:image` は無いが、X は `og:image` を使う。サイト内の他ページも同じ作り。`<html lang="ja">`、viewport に `viewport-fit=cover`。
- `sitemap.xml` に `career-quiz.html`（lastmod 2026-12-06、priority 0.8）。lastmod の 12-06 は、その後 12-07 の変更が「`?v=` の版だけ」（本文のハッシュが変わらない）ので、`tools/seo-lastmod.json` の決まりどおり。誤りではない。`robots.txt` は全許可＋sitemap。
- お問い合わせリンクは `https://forms.gle/JpJCe63qwq51z9qH7`、`target=_blank rel="noopener noreferrer"`。

## blockers

なし。

## should-fix

なし。

## nits（今は害がない。直すかは Kou の判断）

**N1. 結果の面のフッターのリンク（トップへ・プライバシーポリシー）が同じタブで開き、結果が消える。**
結果は保存しない設計（ブラウザに何も残さない）なので、結果の面でフッターを押すと、戻っても結果は出ない（`career-quiz.html:225-229`）。お問い合わせだけは新しいタブ。シェアをしたあとでプライバシーを確かめたい人が、結果と画像を失う。
貼る文:
```
career-quiz.html の page-foot のリンクのうち、結果の面で押すと結果が消えるもの（「SANGA TOOLBOX のトップへ」index.html、「プライバシーポリシー」privacy.html、225〜228 行付近）を、お問い合わせと同じく target="_blank" rel="noopener noreferrer" にして、リンクの中に visually-hidden の「（新しいタブで開きます）」を足してください。設定の面でも同じリンクなので、新しいタブで開く形でそろえてよいかは Kou に確認してから。文書（docs/career-quiz.md のフッターの記述）も同じ PR で。
```
（設定の面では結果が無いので、直さず「結果の面だけ」新しいタブにする手もある。Kou の好みで。）

**N2. 「候補を隠す」つまみが高さ 36px**（`career-quiz.css:1022`、`.bar-toggle { min-height: 36px }`）。他のボタンは 44px 以上にそろっているが、ここだけ小さい。WCAG 2.2 の最小（24px）は満たす。
貼る文:
```
career-quiz.css の .bar-toggle の min-height を 36px から 44px にしてください。固定バーの高さの上限（320 幅で 40%）に収まるか、320×568・390×844 の出題で確かめて、収まらなければ 40px にとどめてください。
```

**N3. docs の題が古いまま。** `docs/design/career-sanga-DESIGN.md` の 1 行目と `docs/career-quiz.md:553`・`PROJECT_CONTEXT.md:87` の「方向 B-2「白いカードの横並び」」は、今の縦の一覧とは合わない呼び名（変更メモの日付つきの記録は残してあって、§5.3・§5.4 は「廃止」と書き直してあり、内容は合っとる）。
貼る文:
```
docs/design/career-sanga-DESIGN.md の 1 行目、docs/career-quiz.md の 553 行付近、PROJECT_CONTEXT.md の 87 行付近の「方向 B-2「白いカードの横並び」」に、「（2026-12-06 の UX 改善で、経歴は縦の一覧になった）」を一言足してください。変更メモの履歴は消さないでください。
```

**N4. （確認だけ）実機の iPhone・Android での表示は見ていない。** 結果の画像は canvas で作るので、字は端末のシステムフォント（`-apple-system, "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif`）で描かれる。この箱の画像では、箱にある代替フォントのせいで、カタカナの「リ」「ウ」「ヨ」が詰まって見える所がある（`390-r1-school-all-generated-image.png` の「#キャリアパスサンガ」「チョン・ウヨン」）。DOM の結果の行は同じ字が普通に出ているので、画像だけの描画の違いで、実機の Hiragino／Noto Sans CJK では出ないはず。**Kou の iPhone で結果の画像を 1 回見て、字の詰まりがないか確かめてほしい。** タイトル（Career Path SANGA）と称号の間は、「サンガの生き証人」のときに約 36px（コメントの基準は 40px 以上、`career-quiz-share-image.js` の `RANK.left`）。重なってはいない。

## 前回の保留（のぞき幅・N1〜N3）の結論

- のぞき幅（S1）・N2・N3: **カルーセルとドックの廃止で解消（該当なし）**。Kou の決定は不要になった。
- N1: **修正済み**（実測で確認）。
- 私の過去の仕様と違う点（縦の一覧、どの行からでも開ける、難易度の廃止、ヒント 3 種類、年代の対象、称号の名前、シェア文の形）はすべて Kou の指示でコミットメッセージ・`docs/career-quiz.md`・DESIGN の変更メモに日付つきで残っている。バグとは扱っていない。

## まだ確かめていないこと

- iPhone・Android の実機（タップの感触、画像の字、`navigator.share` でファイルを渡す共有シート）。cloudflared 未導入の件は据え置き。
- 実際のクリップボードのコピー（headless では許可がなく、フォールバックの「自動ではコピーできませんでした。選んだ文をコピーしてください。」が出るのだけ確認）。
- 本番の計測の集計の値（Analytics Engine の中身は見ていない・POST もしていない）。
- 事実としての経歴の正しさ（選手の学校・クラブ）。画面とデータの一致と、データの内部の整合だけ確かめた。事実は出典の CSV・`sources.md`（公開しない）側の責任。

## 補足（検査のとき気づいた、サイトの問題ではないこと）

Playwright の `fullPage: true` のスクリーンショットを撮ると、そのあとの `(hover: hover) and (pointer: fine)` の判定が true に変わり、行の動詞が「タップで開く」から「クリックで開く」に見える（エミュレーションの副作用で、実機では出ない。`mm2.js` で再現確認）。
