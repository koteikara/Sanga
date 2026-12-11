> [!NOTE]
> この文書は #438 を白いカード（方向 B-2）に作り直したときの指示書です。#438 でマージ済みで、カルーセル・「次のヒント」などはその後 2026-12-06 に縦の一覧などへ置き換わりました。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/career-quiz.md`、`docs/design/career-sanga-DESIGN.md`
> 移動元: `/workspace/sanga/instructions/career-sanga-quiz-redesign.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11
> 省略: 末尾の付録「新しい DESIGN.md の全文」は、コミット `bca3fba` の `docs/design/career-sanga-DESIGN.md` と書式の差を除いて同じなので、アーカイブでは省きました（git 履歴で読めます）。

# 指示書: Career Path SANGA の作り直し（Draft PR #438 に積む）

この指示書は **Kou が Claude Code に貼る**もの。Cubo（監査役）が書いた。Cubo はリポジトリのコードを書かない。実装・コミット・push はあなた（Claude Code）がやる。日付: 2026-12-05。Kou の決定は 22:38〜22:51 JST（見た目の作り直し）。プライバシーの 1 文は 23:05 JST。

## 0. 前提（先に読む）

- リポジトリ `koteikara/Sanga`。静的サイト（Star Server の無料プラン、サーバー側の処理なし）。対象は **Draft PR #438**（Career Path SANGA、Q3）。ブランチ `claude/elegant-albattani-ucp0r4`、いまの head は `48a942d`。**同じブランチに新しいコミットを積む**（force push しない、新しいブランチや新しい PR を作らない）。PR は **Draft のまま**。Ready にしない。マージしない。サイトもデプロイしない。Cloudflare の Worker も触らない。PR にコメントを書かない（報告は Kou への最終メッセージに書く。PR 本文の更新は §4 のとおり、このタスクで許す）。
- `GITHUB_TOKEN` / `GITHUB_TOKEN_SANGA` などのトークンを、出力・ログ・リモート URL に出さない。
- 見た目の正本は、この指示書の末尾に全文を載せた **新しい DESIGN.md**。置き場所はリポジトリの **`docs/design/career-sanga-DESIGN.md`**（PR #438 の head に既にある旧版を、中身を**バイト単位で同じ**に置き換える。リポジトリ内パスの調整と誤字だけ可）。コードより先にこの置き換えをコミットしてよい。`docs/career-quiz.md` の「見た目」と「フォント」の節（方向 B・マニラ紙・`--tab` の記述）も、同じ PR で新しい決定に合わせて直す。**ドキュメントはコードと同じ PR に入れる**。
- 決まりは、新しい DESIGN.md が旧版と旧い指示書（`career-sanga-quiz.md`）より**優先**する。食い違ったら、この指示書と新しい DESIGN.md が勝つ。ただし次は旧い指示書のまま変えない（§3）。
- Kou の決定（Cubo が要約。細部は DESIGN.md が正本）:
  1. カードはマニラ紙をやめ、ほぼ白のカード（薄いラベンダーグレーの面、大きくぼかした薄い影、角 24px、広い余白、罫・飾りなし）。クラブ名（学校名）を大きく。ページ地は入口と同じ紫のまま。
  2. 経歴の枠は横 1 列のカルーセル（CSS の scroll-snap）。中央に 1 枚、両隣が端からのぞく。上に全枠の小さいタブ 1 行（押すとその枠へ）。
  3. 「次のヒント」は右端に半分隠して固定。1 回目で全部出て「次のヒント（点が下がる）」、2 回目で開く。3 秒で引っ込む。
  4. 四択と点数は画面の下に固定。枠が 22 でも 4 選手が見える。
  5. 進行は丸いリング。真ん中に「3/10」。進むとき弧が約 0.4 秒で伸びる。
  6. 最後の問のあと、紫の板が左右から閉じ、結果が出る。
  7. 結果は画像（`<canvas>`、ブラウザの中だけ）にして共有できる。
- **旧 S1（閉じた枠を 3 列の小さい札にする案）は取り下げた。実装しない。**

## 1. 目的

(1) 枠が多い選手（22 枠）でも、問を出した直後に 4 人の候補が全部見えて、枠を開く操作が迷わないようにする。(2) 見た目を、白いカードの落ち着いた作りに変える。(3) 結果を画像にして X などで共有できるようにする。得点の式・出題の規則・計測は変えない。

## 2. 作るもの（仕様）

DESIGN.md §5〜§6 が細部の正本。ここは作業の順と、DESIGN.md に書いていない実装上の決めごと。

### 2.1 順序（小さいコミットに分ける）

1. `docs/design/career-sanga-DESIGN.md` の置き換え（末尾の全文）。
2. トークンの入れ替え（`career-quiz.css` の `:root`。マニラ紙の色と `--tab` を消し、DESIGN.md §2.2 のトークンを入れる。生の HEX を散らさない）。設定・結果・答え合わせのカードを白に。
3. 出題の面: 下の固定バー（リング・点・スキップ・四択 2×2）、カルーセル、タブ、「次のヒント」の 2 回操作。
4. 紫の板（§5.8）。
5. 結果の画像（新ファイル `public/assets/career-quiz-share-image.js`）とモーダル、共有。
6. 監査の残り（§4）、`public/privacy.html` の 1 文（§2.3）、ドキュメント、検査、`fix:asset-versions`、スクリーンショット、PR 本文。

### 2.2 実装の決めごと（DESIGN.md に無い部分）

- HTML: `#play` は大きな白いカード（`.sheet`）にしない（DESIGN.md §5 の骨組み）。見出し行 → 開いた枠の状態（`#box-status`。出題中の「いま当てると n 点」はバーにも出すので、バー側は `aria-hidden="true"` にして二重に読まれないようにする）→ タブ（`#tabs`）→ カルーセル（`#cards`）→ 答え合わせ（`#answer`）の順。四択（`#choices`）、リング、合計点、スキップは `#play-bar`（固定バー）の中へ移す。ドット（`#progress-dots`）と「n / 10 問」の行は消す。`id` を変えたら PR 本文に旧 → 新の一覧を書く（Cubo の監査のスクリプトが使うため。可能な限り既存の `id` は残す）。
- `#next-hint` は、新しい入れ物（固定、幅 `min(100%, 40rem)`、`overflow: clip`、`pointer-events: none`）の中のボタンにする。`aria-expanded`、`aria-controls` は付けなくてよい（開く先が 1 つの領域でないため）。状態は JS の変数（`hintArmed`）と `data-state="armed|tucked"` で持つ。3 秒のタイマーは `setTimeout`。**問が変わる・答える・スキップする・結果へ進むときは、必ずタイマーを消して閉じた形に戻す**。
- 次のヒントの 2 回目の操作で呼ぶのは、今までと同じ `Core.openNext`。**1 回目では状態（`state`）を変えない**（点が下がるのは 2 回目だけ）。
- カルーセルの「いまの枠」は JS の変数 1 つ（`currentCard`）で持ち、スクロールが止まったときだけ更新する。ヒント・タブで動かすときは、動かす先を `currentCard` にすぐ入れてよい。
- 板（§5.8）の呼び出し: `#next-question` の `click` で `state.phase === "finished"` になるとき（今の `renderResult()` の直前）に、板の動き → 切り替え → 開く、の順にする。`renderResult()` 自体の中身（計測を含まない）は変えない。
- 画像: `career-quiz-share-image.js` は `window.CareerQuizShareImage = { render }` だけを公開する。`render({ summary, settingLabel, name, subtitle, hashtag, url })` が `Promise<Blob>`（PNG）を返す。`name`・`subtitle`・`hashtag`・`url` は `CareerQuizCore.NAME / SUBTITLE / HASHTAG / PAGE_URL` を渡す（名前を二重に書かない）。画面（DOM）に触れない。`career-quiz.html` の読み込み順は `career-quiz-core.js` → `career-quiz-share-image.js` → `career-quiz.js`（どれも `defer`）。`?v=` は `npm run fix:asset-versions` で入れる。
- スキップの印: シェア文（既存）ではスキップは 🔴 のままでよい（文面は変えない）。画像では、DESIGN.md §5.9 のとおり – で描く。
- 満点: 結果の「/ 100 点」は固定の文字になっている（`career-quiz.html` の `.result-max`）。対象が 10 人未満の設定では問数が 10 より少ないので、**満点 = 問数 × 10** に直す（画面と画像の両方）。直したら PR 本文に書く。
- 画像を作るのに `document.fonts.load()` を、**使う書体と描く文字列を指定して**呼ぶこと（DESIGN.md §5.9）。`document.fonts.ready` だけでは、画面で使っていない太さの JetBrains Mono が読まれない。
- 名前を Shippori で描かない（字が足りない。選手名は約 415 字ある）。システムのゴシックで描く。`ctx.font` に書く字体の並びは DESIGN.md §5.9 のとおり。**これは意図した決めごと**で、端末に日本語のフォントが無ければ画面と同じに字が抜ける（許す）。
- iOS の共有の癖: 画像は「結果を画像でシェア」を押した時点で作っておき、「この画像をシェア」のクリックの処理では **`await` を挟まずに** `navigator.share({ files, text })` を呼ぶ（DESIGN.md §5.9）。iOS では共有先によっては、画像と一緒の `text` を捨てることがある（アプリ側の仕様）。そのため、モーダルの外の既存の「コピー」（文）は残す。この注意を `docs/career-quiz.md` に 1 行書く。
- 新しい依存を入れない（`html2canvas` などのライブラリ、CDN、外部画像、`npm` の新しい依存を入れない）。

### 2.3 `privacy.html` に足す 1 文（同じ PR。2026-12-05 23:05 JST、Kou）

PR #438 の head の `public/privacy.html`「1-2. クイズの回答の集計」（`<section class="doc-sec" id="quiz-events">`）に、次の **1 文だけ**を足す。計測の欄・表・ほかの節は変えない（結果の画像は外部へ送らないので、「5. 外部へ送られる情報の一覧」には足さない）。

置き場所: 同じ節の `</ul>` の直後、`</section>` の直前（新しい `<p>`。この節のリストは Analytics Engine に記録するものの説明なので、リストの項目にはしない）。

足す HTML（このとおり。前後の空行の有無は、隣の節に合わせる）:

```html
  <p>結果の画像は、お使いのブラウザ（端末）の中で作り、このサイトや外部のサーバーへは送りません。</p>
```

直前は、いま次の行で終わっている:

```html
    <li>この計測は本番のサイト（sangasanga.stars.ne.jp）を開いたときだけ動きます。</li>
  </ul>
</section>
```

文のあとの形:

```html
    <li>この計測は本番のサイト（sangasanga.stars.ne.jp）を開いたときだけ動きます。</li>
  </ul>
  <p>結果の画像は、お使いのブラウザ（端末）の中で作り、このサイトや外部のサーバーへは送りません。</p>
</section>
```

- 文言はこれ以外にしない（「Canvas」などの用語は足さない）。
- 文を足したあと、同じ作業の中で `node tools/build-seo.mjs` を回す（`privacy.html` の指紋が変わるため。回さないと `check:static` が落ちる）。`tools/seo-lastmod.json` の `privacy.html` の `lastmod` は、このコマンドを回した日（JST）になる。これは sitemap 用の「中身が変わった日」であり、画面の「最終更新日」とは別に扱う。
- **画面の「最終更新日: 2026年12月5日」（7. 変更、148 行付近）は、この実装のコミットでは動かさない。** 最終更新日はデプロイする日（Asia/Tokyo）に合わせる（`docs/career-quiz.md`、`docs/site-index.md`、HTML 内のコメントのとおり）。扱いの続きは §4 の S4。
- `［未定` は置かない。`privacy.html` のほかの文、お問い合わせの `href`、CSS、計測の説明は触らない。
- `docs/career-quiz.md`（名前を変えるときに触る場所、または「1-2」への言及）と、必要なら `docs/quiz-events.md` に、この 1 文を足したことを短く書いてよい。

## 3. 変えてはいけないもの（旧い指示書と監査のとおり）

- 得点の式 `ceil(10×(N−k+1)÷N)`、ヒントは古い順、パウリーニョ（M201/M398）が同じ 1 回に両方正解にならない、四択に同じ名前が並ばない、ウィキのみの注記の条件。`career-quiz-core.js` は、**名前の定数とシェア文を含めて変えない**（このタスクで触る理由が無い。もし必要なら、理由を報告に書き、Kou の OK を待つ）。`tools/check-career-quiz-core.mjs` も変えない。
- 難易度の表示: 「やさしい」「ふつう」「むずかしい」「指定なし（混ぜる）」。並びも同じ。学校名の表記規則（「高校」だけ、など）。
- 計測: `quiz-events.js`、Worker（`workers/quiz-events/`）、受け口の欄（`quiz_answered` の `v,event,quiz,runId,q,result(,difficulty)`、`quiz_share_clicked` の `v,event,quiz,target`）、`runId`（メモリだけ。1 から。10000 未満）を変えない。新しく集めるデータは**無い**。画像の中身は画面に出ている名前・結果・設定だけで、どこへも送らない。`target` の種類（`x` `line` `copy` `native`）も増やさない（画像の共有は DESIGN.md §5.9 の対応づけ）。
- 保存: Cookie・`localStorage`・`sessionStorage`・`IndexedDB` を使わない。URL のクエリ・ハッシュを読み書きしない。`Blob` の URL（`createObjectURL`）はメモリの中だけで、使い終わったら `revokeObjectURL`。
- 分析 ID `career-quiz`、既存のファイル名（`career-quiz.html` / `career-quiz.css` / `career-quiz.js` / `career-quiz-core.js` / `career-quiz.json`）は変えない。新しいファイルは `career-quiz-share-image.js` と、フォントの字の一覧 `shippori-mincho-semibold-subset-chars.txt` だけ。
- **unlisted のまま**: `index.html`・`public/data/tools.json`・`sitemap.xml`・`build-seo.mjs` に `career-quiz` を入れない。`<meta name="robots" content="noindex">` を残す。canonical・OGP は足さない。
- ページ地は CSS だけ（WebGL・新しい JS なし）。出典コメントを残す。
- `sources.md` と非公開の CSV を `public/` や公開リポジトリに入れない。
- プライバシー: `public/privacy.html` は **§2.3 の 1 文だけ**を足す（「1-2. クイズの回答の集計」のリストの直後）。計測の説明（記録する項目、シェアボタンの種類、表の行）は今のままで正しい（画像の共有も `native` / `x` として同じ範囲。新しい記録は無い）。ほかの節や表は変えない。画面の最終更新日は §4 の S4。

## 4. 監査の残り（同じ PR で直す）

- **S2（意図を引き継ぐ）**: 「次のヒント」で開いた枠が、見える位置（カルーセルの中央）に来ること。上のカルーセルの動きで満たす。「開いた枠 n/N　いま当てると x 点」が、固定バーの中にも出ること（§2.2）。確かめ: 390×844 の M306（14 枠）と M361（22 枠）で、2 回の操作を繰り返して全部の枠を開くたびに、開いた枠のカードが画面の中に入り、固定バーの上端より上にある。
- **S3**: PR 本文のスクリーンショットを、画像として出る形で埋め込み直す: `![説明](https://raw.githubusercontent.com/koteikara/Sanga/<SHA>/docs/ai/screenshots/2026-12-05-career-quiz-q3/<file>)`（バッククォートで囲まない）。`<SHA>` は、スクリーンショットを入れたコミットの SHA（先に push してから本文を書く）。旧いマニラ紙の画面のスクリーンショットは、同じフォルダから消し、新しい画面のものに差し替える。
- **S4**: 画面の最終更新日（`public/privacy.html`「7. 変更」の「最終更新日: 2026年12月5日」）は、**デプロイする日（Asia/Tokyo）**で決める。この実装のコミットでは 12/5 のままにする（§2.3）。デプロイが 2026-12-05 のうちなら、日付はそのままでよい（文を足したあとに回した `build-seo` の結果を残す）。**デプロイが 2026-12-06 以降なら、デプロイ直前に**最終更新日をその日（例: `2026年12月6日`）に直し、もう一度 `node tools/build-seo.mjs` を回して `seo-lastmod.json` と sitemap を更新してから出す。`［未定` は置かない。この手順を PR 本文の「デプロイ前にすること」に書く（デプロイそのものは、Kou の OK があるまでしない）。
- **N1**: PR 本文の「`git diff --check` も問題なし」を、「OFL.txt 2 つは上流の文面のまま、行末の空白が 1 か所ずつある（直さない）」に直す。`git diff --check` を回し、OFL.txt 以外に指摘が無いことも確かめる。
- **N2**: 結果の行の「10 問」が 390px で割れない（`.result-no` に `white-space: nowrap`。DESIGN.md §5.7 にも書いてある）。
- **N3**: ページの `<title>` の区切りを、他のページと同じ半角の ` | ` にそろえる（例: `Career Path SANGA | サンガ選手の経歴クイズ | SANGA TOOLBOX`。`title` を変えたら `docs/career-quiz.md`「名前を変えるときに触る場所」も合わせる）。
- **N4（字の検査）**: DESIGN.md §7 の「フォントの字の検査」を足す。`shippori-mincho-semibold-subset-chars.txt`（サブセットの 30 字。ASCII は別に扱う）をフォントの隣に置き、Shippori で描く文字列（`career-quiz.html` の見出し、`career-quiz.js` に直接書いた見出し、画像のタイトルと副題の定数）の字が全部入っていることを、`npm run check:static` の中の小さな Node の検査で確かめる。一覧とフォントが合っていることは fontTools で 1 回だけ確かめ（`pip install fonttools brotli` はリポジトリの依存にしない）、PR 本文に書く。新しい見出し（モーダルの「結果」など）は、30 字と ASCII の中で書く。
- **確かめて伝えること（コードの直しではない）**: 枠が 11 以上の選手では、2 枠目を開いても 10 点のまま（仕様の式の結果で、バグではない）。PR 本文に 1 行書いてよい。

## 5. 終わりの確認（PR 本文に結果を書く）

幅 **390×844、320×568、1366×768** の 3 つで、次のスクリーンショットを撮る。`docs/ai/screenshots/2026-12-05-career-quiz-q3/` に置く（ファイル名に幅と場面を入れる）:

1. 設定の面。
2. **枠 22 の選手（レナンモッタ M361、「プロも含む」）の、問を出した直後**。固定バーの 4 人の候補が全部入っていること、カルーセルの中央の 1 枚と両隣のぞき、タブの行が見えること。
3. ヒントを開いたあと（M361 で 8 枠目くらいまで開いた画面。タブの開いた・閉じたの区別、中央のカード、「次のヒント」の 1 回目で全部出た形）。
4. 答え合わせの面。
5. 紫の板が閉じかけている途中の 1 枚（390 だけでよい。Playwright で遷移を一時停止して撮る）。
6. 結果の面。
7. 結果の画像のモーダル（画像、注記、3 つのボタン）。画像そのもの（PNG）も 1 枚ずつ保存して見せる: 正解・不正解・スキップが混ざった 10 問、長い名前（10 字）を含む例、10 問未満の設定の例。

そのほか、**数字と実行**の確認:

- **ビューポートの測定**: 390×844 と 320×568 の問の直後に、四択 4 つの下端がビューポートの中に収まり、固定バーの高さが画面の 40% 以内（答え合わせ中は 45% 以内）。枠 7・10・14・22 で測って、数字を PR 本文に。「次のヒント」の入れ物が、カードの字に重ならないこと。
- **ヒント 2 回操作**: 1 回目で `aria-expanded="true"` になり、`state.opened` が増えない。3 秒放置で戻り、点が変わらない。2 回目で開く。キーボード（Tab → Enter → Enter）でも同じ。全部の枠を最後まで開ける。
- **自動プレイ**: 前と同じ観点で、16 通りの設定（ヒント 2 × 対象 3 × 難易度）を UI で最後まで遊び、点が `ceil(10×(N−k+1)÷N)` と全問一致、最初は 1 枠目だけ開く、閉じた枠の中身が DOM に出ない、四択が 4 つで名前が重ならない、を**食い違い 0**で確かめる。今回は「次のヒント」が 2 回操作なので、遊ぶスクリプトもそれに合わせる。`npm run check` が通る。
- **動きを減らす設定の実行**: Playwright の `reducedMotion: "reduce"` で、カルーセルが `behavior: "auto"`（スムーズでない）、リングの `transition` が無い、紫の板が出ずにすぐ結果、「次のヒント」の出入りに動きが無い、ブロブのアニメが `none`、であること。数値で示す。
- **キーボードだけの実行**: 設定 → 出題（タブ、カルーセルの ← →、「次のヒント」2 回、四択、スキップ）→ 結果 → 画像のモーダル（開く、共有またはダウンロード、Esc、閉じる）→ もう一度遊ぶ、まで、マウスなしで行けること。手順を PR 本文に。
- **コントラストの数値**: 実際に描かれた色で測る（スクリプトで計算）。カードの上の本文 4.5:1 以上、リングの弧・フォーカスリング・二次ボタンの枠 3:1 以上、地の上の白（タイトル、タブ、フッター）。DESIGN.md §2 の数値と比べて、表で PR 本文に。
- **結果の画像**: 1200×675 の PNG で、署名が正しく、`blob.type === "image/png"`。Playwright で `navigator.share` / `navigator.canShare` を差し替え（記録だけ）、(a) `canShare` が true のとき `share({ files: [File], text })` が `await` なしのクリックの中で呼ばれる、(b) false のとき ダウンロード → X の投稿画面（`text` に `#キャリアパスサンガ` と URL）、を確かめる。**画像を作る間、外へのネットワーク通信が 0**（`sendBeacon` の計測の送信を除く。画像のための通信が 0 であること）。
- **計測が変わっていない**: 本番のホストを装って（`sendBeacon` を差し替えて記録だけ。外へは送らない）、`quiz_answered` と `quiz_share_clicked` の欄が前と同じ、`runId`・`difficulty` の扱いが前と同じ、画像のシェアで `target: "native"`（PC の方法で `"x"`）であること。新しい欄・新しい通信が無い。
- **外部通信**: ローカルでは 0（押したリンクの遷移を除く）。Cookie 0。保存領域 0。コンソールのコードのエラー 0。
- `npm run check`（`check:static` と `check:squad`）が通る。CI の 3 件（静的検証、変更範囲を判定、squad-checks）が緑。`npm run fix:asset-versions` を回して `?v=` を更新してある。`tools/check-static-assets.mjs` の `checkHtmlReferences("career-quiz.html", [...])` に新しい JS を足し、`career-quiz-share-image.js` を読んでよいのは `career-quiz.html` だけ、という扱いを既存の同種の検査に合わせて足す。
- ドキュメント（同じ PR）: `public/privacy.html`（§2.3 の 1 文。最終更新日は S4）、`docs/design/career-sanga-DESIGN.md`（置き換え）、`docs/career-quiz.md`（見た目、フォント、ページ、画面。新しいファイル、結果の画像、iOS の注意、満点の直し、privacy の 1 文）、`docs/quiz-events.md`（必要なら 1 行）、`site-index`、`project-structure`、`AGENTS.md`、`PROJECT_CONTEXT.md` のうち、ファイルの一覧を持っているもの。

## 6. 実機テスト（Kou の iPhone）— push のあとにやる。コミットしない

Kou は、マージの前に、実際の iPhone でこのページを触りたい。`navigator.share` でファイルを共有するには **安全な接続（HTTPS）** が要るので、Cloudflare の Quick Tunnel で一時的な HTTPS の URL を作る。

1. §5 までを終えて push したあと、PR ブランチの **`./public` だけ**をローカルで配る。リポジトリの根（`sources.md` や非公開の CSV がある場所）を配ってはいけない。例（どれも、リポジトリの外に置く一時ファイルか、インストール不要のもの）:
   - Python があるとき: `py -m http.server 8438 --bind 127.0.0.1 --directory public`
   - 無いとき: Node の一時スクリプトを `%TEMP%\sanga-tunnel\` に書いて動かす（`public/` だけを配る。`..` を含むパスは拒否する）。`npx` で新しいパッケージを入れる場合は、先に Kou に確認する。
   - 配る前に `ls public` で、`sources.md`・CSV・`.env` が無いことを確かめる。
2. `cloudflared` が無ければ、**インストールのコマンドを Kou に見せて、入れてよいか確認してから**入れる。Windows では `winget install --id Cloudflare.cloudflared`（`winget search cloudflared` で名前を確かめてから）。アカウントは要らない。ログインしない。
3. 別のプロセスで `cloudflared tunnel --url http://localhost:8438`。出力に出る `https://<ランダムな名前>.trycloudflare.com` を取り、**`https://<名前>.trycloudflare.com/career-quiz.html`** を Kou に知らせる（これが iPhone で開く URL。ブラウザは Safari）。URL は起動のたびに変わる。
4. **計測が記録されないこと**を確かめて伝える: このページの `quiz-events.js` と `analytics.js` は、ホスト名が `sangasanga.stars.ne.jp` のときだけ送る（`location.hostname !== HOST` で何もしない）。`*.trycloudflare.com` では何も送らず、Worker の `ALLOWED_ORIGIN`（`workers/quiz-events/wrangler.jsonc` の `https://sangasanga.stars.ne.jp`）にも一致しない。ブラウザの通信記録で、`sanga-quiz-events.koteikara.workers.dev` と Cloudflare Web Analytics への通信が **0** であること、プレイヤーにエラーが出ないこと（コンソールのコードのエラーも 0）を確かめる。**本番の Worker へテストの POST を送らない**（書き込みになるため。コードの読みと通信記録で確かめる）。
5. サーバーと tunnel を動かしたまま、Kou が「終わった」と言うまで待つ。Kou から言われたら、**自分で起こしたサーバーと tunnel のプロセスだけ**を止める（ほかのプロセスは止めない）。止めたことを報告する。
6. このテストのための設定・スクリプト・ログをコミットしない（`git status` が空であること）。一時ファイルはリポジトリの外。`package.json` や lockfile を変えない。
7. Kou が見るもの（Kou に伝えてよい）: 結果の画像のモーダルで「この画像をシェア」→ iOS の共有シートに画像が出るか、X アプリに画像と文が渡るか（文が捨てられても既存のコピーがある）、画像の長押しで写真に保存できるか、ホーム画面の下の固定バーが Safari のツールバーに隠れないか、右端の「次のヒント」が押しやすいか、板の動き。

## 7. 報告のしかた

- Draft のまま、同じブランチに push する。マージ・Ready・デプロイ・Worker の変更はしない。
- Kou への報告に書く: 新しい head の SHA、変えたファイルの一覧（新しいファイルを含む。`privacy.html` の 1 文と、回した `build-seo` の差分）、§5 の確認の結果（数字つき）、`id` の旧 → 新、PR 本文の更新（スクリーンショット S3、S4、N1）、迷って決めたこと、実機（§6）で分かったこと（例: 画像のシェアの文が iOS で捨てられるか）、§6 の URL。アクセント `#0E7490`、結果画像の大きさ 1200×675（横長 16:9）、`privacy.html` の 1 文は、すでに決まっている（判断を求めない）。
- 出来ないことがあれば、無理に通さず、理由を書く。

---

## 付録: 新しい DESIGN.md の全文（`docs/design/career-sanga-DESIGN.md` に、このとおり置く）

［アーカイブでは省略: ここにあった DESIGN.md の全文は、コミット `bca3fba` の `docs/design/career-sanga-DESIGN.md` と書式の差を除いて同じです。`git show bca3fba:docs/design/career-sanga-DESIGN.md` で読めます。］
