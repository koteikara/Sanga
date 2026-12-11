> [!NOTE]
> この文書は、Career Path SANGA の見た目の方向（A 移籍チケット／B スカウティングファイル／C 経歴の路線図）を比べたデザインメモ（2026-12-05）です。B を選んだあと、白いカード（B-2）を経て、2026-12-06 に SUPPORTER TIMELINE に合わせた見た目へ置き換わりました。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/design/career-sanga-DESIGN.md`
> 移動元: `/workspace/sanga/design/career-sanga-design-notes.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11
> リンクの書き換え: 文中の `career-sanga-DESIGN.md`（方向 B の版）へのリンクは、同じ版が残っている git のコミット `48a942d` を指すように直しました。

# キャリアサンガ デザインメモ（2026-12-05）

調査日: 2026-12-05（Asia/Tokyo）。事実は一次資料または明記した二次資料に限る。未確認は未確認と書く。

関連ファイル:

- 仕様: `/workspace/nova/career-sanga-quiz-spec.md`（Kou 承認済み。配色は中立）
- 指示書: `/workspace/sanga/instructions/career-sanga-quiz.md`
- 実装用トークン: [`career-sanga-DESIGN.md`](https://github.com/koteikara/Sanga/blob/48a942d/docs/design/career-sanga-DESIGN.md)（**方向 B「スカウティングファイル」**。Claude Code は実装前にこれを読む。Q3 で `docs/design/career-sanga-DESIGN.md` にコピーする）

## 決定（2026-12-05 13:08 JST）

Kou が方向 **B「スカウティングファイル」** を選んだ。A「移籍チケット」と C「経歴の路線図」は採用しない。DESIGN.md は B を本体として書き直した（A/C は末尾に記録のみ）。指示書 `career-sanga-quiz.md` の Q3 も、この DESIGN.md に従うこと、リポジトリへのコピー、自己点検、自己ホストフォントのライセンスを追記して更新した。

---

## 1. Juice-1 / MagicPath — 調査結果と判断

Kou が共有した発表: [Pietro Schirano (@skirano) の投稿](https://x.com/skirano/status/2128907172826288167)（2026-12-04 17:39 UTC = 2026-12-05 02:39 JST）。動画は `/workspace/x-juice1.mp4` に保存済み（約 2.8 MB、1280×720）。中身の解釈は本メモではしない。

### 何か

MagicPath（CEO Pietro Schirano）が 2026-12-04 に出した、自社称「最初の design taste model」。公式の説明は、通常の LLM と違い「デザイナーのように推論して働く」よう訓練した、というもの。プロンプト（brief）を渡すと、完成した HTML ページ 1 枚と、そのページ用に生成した画像が返る。

公式の主張（自社計測。独立検証は見当たらない）:

- 規模は 27B。スレッドでは「パソコンに載る大きさでも自社ベンチで Opus に勝つ」とある
- ベンチマーク [Slop Off](https://tryjuice.ai/slop-off): 自社の判定モデルが「優れたページと弱いページ」で専門家と 82% 一致する、と主張。23 プロンプト（サイト 14、Web アプリ 3、iPhone 画面 6）のワンショットで、Juice のページの 92% が slop なし、次点は 67%。比較対象のページ表記は Claude Opus 5.5、GPT-6.2 Astra、Gemini 4 Carbon、Muse Spark 1.3。発表スレッドは Fable も挙げているが、Slop Off の一覧には無い
- [マニフェスト](https://tryjuice.ai/manifesto): 大量データで平均に寄るのを避けるため「訓練中に見たデザインはごく少ない」と書く。目的は日常使いのモデルの置き換えではなく、「taste が要るときの顧問」

**未確認・注意:** 判定モデルもプロンプトも自社製で公開されていない。[Sulat のハンズオン（2026-12-05）](https://news.sulat.com/2026/12/05/juice-design-model/) と [The Neural Feed](https://theneuralfeed.com/article/ex-anthropic-designer-says-juice-1-beats-opus-and-gemini-4-at-design/02nt7kru) は、数字は自社発表であり独立評価はまだ無い、と明記している。ウェイトのダウンロードリンクは公式ページに無い（スレッドの「パソコンに載る」はローカル実行の案内ではない）。Sulat は同じプロンプトでも回ごとにページの長さ・写真枚数・欠陥の有無がかなり変わった、と報告している。

### 使い方（アクセス）

公式は [tryjuice.ai](https://tryjuice.ai) / [Juice Platform](https://tryjuice.ai/platform)。

| 経路 | 内容 | 出典 |
| --- | --- | --- |
| 研究プレビュー／Playground | ダッシュボードでプロンプトを試す。API キー不要。クレジットは消費する | [Playground ドキュメント](https://tryjuice.ai/platform/docs/playground) |
| HTTP API | `POST https://api.tryjuice.ai/v1/generations`。キーは `Authorization: Bearer ms_live_...`。完了まで通常数分。HTML は `GET /v1/generations/{id}/html` | [Quick start](https://tryjuice.ai/platform/docs/quick-start) |
| コーディングエージェント用プラグイン | Streamable HTTP MCP `https://api.tryjuice.ai/mcp`（OAuth 2.1。ヘッドレスは API キー可）。スキルは [SKILL.md](https://tryjuice.ai/platform/skills/juice/SKILL.md)。Claude Code / Codex 等向けの導入文が Quick start にある | [Build with your agent](https://tryjuice.ai/platform/docs/agents) |

Claude Code での現実的な経路: ローカルの Claude Code で MCP を足し、ブラウザで OAuth する。公式は、クラウドコンテナはブラウザ OAuth ができないので Connectors に `https://api.tryjuice.ai/mcp` を足す、と書いている。`count` で最大 4 方向まで一度に出せる。サインインは Google またはメール（サインイン画面のフッターに Terms / Privacy へのリンクあり）。

公式スキルの方針は「Juice のページを 1:1 で使い、見た目を改善しない」。本クイズの制約（中立配色、選手写真なし、日本語、390px、a11y、静的ホスト）とは衝突する。使うならモックの方向出しに限り、本番は DESIGN.md に落として自前の CSS で組む。

### 料金・無料枠

公式の公開価格表は、サインイン前提の [Billing](https://tryjuice.ai/platform/dashboard/billing) 以外には見つからなかった。ドキュメント上の確定事実は次だけ。

- 生成には正のクレジット残高が要る。不足は `402 INSUFFICIENT_FUNDS`。Billing で追加、または自動リロード
- Playground も API もクレジットを使う
- 同時に pending / processing はアカウントあたり 12 件まで

三次情報（公式料金表ではない）: Sulat はアカウントツールの見積もりを「約 US$0.90 / デザイン」、実測 5 回で $5.38（最安 $0.64 の iPhone 画面、最高 $2.21 のショップ初回）、開始残高 $5.00、所要 2〜3 分、と報告している。この $5 が全新規アカウントの既定なのかは未確認。

### 規約（出力の商用利用）

[https://tryjuice.ai/terms](https://tryjuice.ai/terms) と [https://tryjuice.ai/privacy](https://tryjuice.ai/privacy) は HTTP 200 で存在する（サインイン画面からもリンクされる）。ただし中身は JavaScript アプリで、本文を fetch では取り出せなかった。**利用規約の条文は未読。商用利用の可否・著作権の帰属は、使う前に Kou がブラウザで読む必要がある。** 第三者の LLM Reference は “Commercial use: restricted” と分類しているが、公式条文の引用ではない。

関連して公式ドキュメントが言うこと:

- 生成画像の URL は推測しにくいが公開。ジョブを消すまでホストされ、消すと画像も消える（キャッシュは最大約 1 時間残ることがある）
- 本番や手元に残すなら画像をコピーして差し替える、と [Images & retention](https://tryjuice.ai/platform/docs/images-and-retention) にある
- `designs.tryjuice.ai/...` の共有リンクは明示的にシェアしたときだけ

MagicPath 本体（[magicpath.ai/terms](https://www.magicpath.ai/terms)）は別プロダクトの規約で、Juice（tryjuice.ai）に自動では適用されない、と判断する（適用関係は未確認）。

### 日本語の品質

Juice-1 の日本語組版・コピー品質を測った公開テストは見つからなかった。**未確認。** 以前の MagicPath AI について、日本語プロンプトで文字化けしたという記事（Qiita）はあるが、別製品なので Juice-1 の事実としては使わない。モックを出すなら日本語の実文で試し、崩れを目で見る。

### この案件での使いどころ（判断）

**モックや方向出しの顧問としては現実的。本番の HTML をそのまま載せる用途には向かない。**

向く理由: Claude Code の MCP／スキル経路が公式にあり、数回なら（Sulat の実測を仮の目安にすれば）少額。静的ホストのランタイム依存にはならない。`count` で方向を並べられる。

向かない理由: 研究プレビュー。公式価格が公開されていない。規約本文が未確認。日本語が未検証。出力は写真付きの完成ページで、本クイズは選手写真を使わず公式カラーも模倣しない。公式スキルは「見た目を変えるな」なので、制約を守る実装とは両立しにくい。Sulat は Chromium でギャラリーが空のまま、などの再現ゆれを報告している。生成画像を `tryjuice.ai` の URL のまま本番に置くのは、削除で消える点だけでも避ける。

Kou の小さな予算・無料ホスティング・Claude Code 運用なら、やるとしても「アカウントを作ってクレジットを入れ、質問画面を 390px 想定で 2〜3 方向出して、トークンだけ DESIGN.md に取り込む」。サインアップと課金は Kou 自身の操作。やらない場合でも、下の方向と DESIGN.md だけで Claude Code に渡せる。

---

## 2. Vault（Orbe / Obsidian）から使えること

参照したスナップショット: `/workspace/orbe-vault-1204`（MOC の `updated`: 2026-12-04）と `/workspace/vault/in` のログ。Wiki 本文そのもの（Hallmark ノート、DESIGN.md ノート等）はこのエクスポートに含まれていなかった。以下は MOC・ログの見出しと要約、Orbe 経由の整理、およびライセンスを 2026-12-05 に一次資料で確かめた結果。

推奨する進め方（Vault の「AI へ DESIGN.md を渡して UI の一貫性を高める」。例は [Refero の DESIGN.md for AI Agents](https://styles.refero.design/design-md/design-md-for-ai-agents) / [Claude Code 向け](https://styles.refero.design/design-md/design-md-for-claude-code)）:

1. **実装前に DESIGN.md を書く。** 色は「premium」などの抽象語ではなく、役割つきの HEX を少数（目安 5）。書体の階層、間隔、半径・線・影、主要コンポーネント、禁止事項を具体的に書く
2. 参考は **適応**し、他サイトの DESIGN.md や画面をコピーしない（Refero も「視覚の文脈として使い、中身・状態・制約は自分のプロダクトで足す」と書いている）
3. 初稿のあと、AI に DESIGN.md との照合をさせる
4. Claude Code には「UI を変える前に DESIGN.md を読め」と渡す

反 slop・点検用スキル（効果は作者の主張で、独立評価は未確認。導入は Kou の OK のあと）:

| もの | ライセンス（2026-12-05 確認） | この案件での使い方 |
| --- | --- | --- |
| [nutlope/hallmark](https://github.com/nutlope/hallmark)（[LICENSE](https://github.com/nutlope/hallmark/blob/main/LICENSE)） | MIT | 監査・lint 向き。テーマを「配る」生成は、中立配色・写真禁止と衝突しうる。ロックした DESIGN.md を先に渡す。作者主張の効果は未検証 |
| [emilkowalski/skills](https://github.com/emilkowalski/skills)（[LICENSE](https://github.com/emilkowalski/skills/blob/main/LICENSE)） | MIT | アニメは入場に `ease-in` を使わない（入場は `ease-out`）。`break-ui` で長い選手名、空の設定、ヒント 10 枠以上、空リストなどを当てる。開発用トグルは本番に出さない |
| [google-labs-code/stitch-skills](https://github.com/google-labs-code/stitch-skills)（[LICENSE](https://raw.githubusercontent.com/google-labs-code/stitch-skills/main/LICENSE)、README 末尾） | Apache-2.0。**公式サポート製品ではない**（README 原文: “This is not an officially supported Google product.”） | [Stitch MCP](https://stitch.withgoogle.com/docs/mcp/setup/) が前提。`taste-design` 等は Stitch 向け DESIGN.md 用。本クイズは静的 HTML なので必須ではない。別アカウントと API キーが要る |
| [Amicro（Subhan-code/Amicro--Micro-transitions-）](https://github.com/Subhan-code/Amicro--Micro-transitions-)（[LICENSE](https://raw.githubusercontent.com/Subhan-code/Amicro--Micro-transitions-/master/LICENSE)） | MIT | 押した感、カードをめくる動きは「枠を開く」に参考になる。ただし React + Motion + Tailwind のレジストリなので、**依存としては入れない。** CSS で同じ考え方だけ借り、`prefers-reduced-motion` で止める |

**推奨しない:** shadcn-m3e 系。ライセンスがこの調査では確認できていない。

色と字（Vault の整理を本クイズ向けに具体化）:

- 色は意味に結びつける（正解 / 不正解 / 要確認）。色だけに頼らない
- アクセント書体はおよそ 2 か所まで（例: 見出しに Shippori Mincho、点数・番号に JetBrains Mono）。本文はシステムゴシック
- いまの位置は、左のアクセント罫、繰り返しラベル、ドットのステッパー（「1/6」を点で示す）で出す。小学→プロの枠に合う

動き: 入場は `ease-out`。枠を開く短いフィードバックは可。`transition: all` や width/height/top/left のアニメは避ける（Hallmark の Floor にもある）。減らす設定では開いた状態をいきなり出す。

Sanga 側の既存ルール（指示書 §0 と一致させる）: タップ約 44px、色だけに頼らない、ダイアログがあればフォーカスを閉じ込め・Esc で閉じ・閉じたあと元の操作に戻す。

---

## 3. いまの SANGA TOOLBOX の見た目

入口（`public/assets/index.css`）は公式 Primary `#72246c`（Jリーグブランドガイド、コメントに 2026-11-13 確認）と深い紫 `#2a0a2b`、ネビュラ背景、白文字、`system-ui` / Hiragino / Noto Sans JP、角丸 18px、フォーカスはシアン `#6fd6e8`、タップ 44px、`prefers-reduced-motion` と動きトグルあり。

スタメンメーカー（`public/assets/squad.css`）は紫＋金の盾カードで、スタイル切替（サイバー、ヴェイパー等）もある。カレンダー／タイムラインは入口の紫地の上に白い紙面（`--paper`）を載せる。

共通トップバー（`assets/topbar.css`）はクイズでも既存のまま使う（指示書）。**ページ本体の配色は中立。** `#72246C` を主役にしない。金 `#d4af37`、旧背景 `#750069`、エンブレム、選手写真、`assets/players/` や `assets/logos/` も参照しない。入口や他ツールと「家族」に見せるのはトップバーと非公式の一文、フォームリンク、システムゴシックの本文まで。クイズ画面自体は紙のチケットで差をつける。

リポジトリにはすでに [DM Serif Display](https://github.com/google/fonts/tree/main/ofl/dmserifdisplay)（SIL OFL 1.1、`public/assets/dm-serif-display-*.woff2`）がある。推奨案ではアクセントを 2 書体に限るため、このページでは使わず、Shippori Mincho と JetBrains Mono を自己ホストする（下記 DESIGN.md）。

---

## 4. クイズ画面の制約（仕様の要約）

差別化の核は、問題を出した時点でその選手のヒント枠が全部並び、ラベル（小学・中学・高校・大学・プロ1…）が付き、古い順に 1 枠ずつ開くこと。四択（名前のみ）。10 点を枠の数で按分して切り上げ。不正解・スキップは 0 点でその問は終わり、正解を出す。結果は合計点・正解数・各問で何枠目だったか。偏差値は同じ設定で 100 回未満（仮）または SD=0 のときは出さない。シェアはテキスト（選手名なし、URL あり、`#キャリアサンガ`）。非公式の一文に「京都サンガF.C.」。ウィキのみ注記は、開いた枠にウィキのみがあるときだけ、正解後に小さく出す。

モバイルファースト 390px。枠の多い選手（プロモードで 10 枠以上）でも崩れない。静的サイト、重い依存なし。キーボードだけで最後まで遊べる。

よくあるクイズサイト（大きい四択ボタンを並べただけ、Wordle 風の正方形、同じ角丸カードのグリッド）には寄せない。

---

## 5. デザインの方向（3 案）

どれも CSS だけで組める。写真やアイコンフォントは使わない。**採用は B**（Kou、2026-12-05 13:08 JST）。トークンとコンポーネントの詳細は [`career-sanga-DESIGN.md`](https://github.com/koteikara/Sanga/blob/48a942d/docs/design/career-sanga-DESIGN.md)。

### A. 移籍チケット（不採用）

各ヒント枠を、縦に連なった切符の券片にする。未開封はミシン目と「未開封」、開封すると学校名・クラブ名が行き先のように出る。古い順が旅の順になる。四択は「この券束は誰か」という名札。点数は小さな印字、結果はパンチ穴のような 🟢🔴 ではなく、文字の ○/× と点の列（絵文字に頼らない）。

地は暖かい紙色。強調はスタンプの赤 1 色（公式紫・金は使わない）。390px では券片を縦積みし、「次のヒント」は下に固定。枠が多いときは券をコンパクトにしてラベルは常に見せる。

典型的なクイズ UI と区別しやすく、仕様の「枠を先に並べて古い順に開く」に直結する。

### B. スカウティングファイル（採用、13:08 JST）

スカウト資料のフォルダ。ヒント枠はラベル付きの資料カードで、最初から全部並ぶ。閉じた枠は「まだ見えません」と伏せ線（色だけの黒塗りにしない）。四択は候補のショートリスト（番号＋名前）。正解後のウィキ注記は「一部の経歴はウィキのみ（未確認）」の一文。調べ物めきすぎないよう、非公式のトーンを保つ。配色はマニラ紙 `#F3EDE0` ＋インク `#1A1814` ＋タブの赤茶 `#7A2E0E`（公式紫・金は使わない）。

### C. 経歴の路線図（不採用）

縦の路線に駅として枠を置く。未開封は空の駅、開封で駅名が入る。「次のヒント」で次駅へ。位置は路線上の点（ドットステッパー）と左の罫で示す。一般的なステッパーに見えないよう、時刻表の組版（Mono の番号、明朝の駅名）を強くする。

---

## 6. Claude Code へ渡すとき

1. 指示書と [`career-sanga-DESIGN.md`](https://github.com/koteikara/Sanga/blob/48a942d/docs/design/career-sanga-DESIGN.md) を読ませる。Q3 で `docs/design/career-sanga-DESIGN.md` にコピーする。UI の初稿のあと、DESIGN.md 末尾のリストと 1366/390 のスクリーンショット（break-ui を含む）で自己点検させる
2. 方向は B で確定。A/C に戻すなら Kou の OK が要る
3. Juice を使う場合は、モックだけ。生成 HTML や `tryjuice.ai` の画像 URL を `public/` に置かない。規約は Kou が読んでから
4. Hallmark / emilkowalski のスキルを入れるなら、生成の主ではなく点検用。Stitch は必須にしない
5. フォントは DESIGN.md 指定の 2 系統だけ自己ホストし、各 OFL.txt を隣接して置く。CDN は使わない
6. 検証: 幅 390 と 1366、枠 1、枠 7 以上、長い名前、指定なし、`prefers-reduced-motion`、キーボードのみ、スクリーンリーダーで結果（`aria-live`）

---

## 出典

- Juice 発表: https://x.com/skirano/status/2128907172826288167
- https://tryjuice.ai/manifesto , https://tryjuice.ai/slop-off , https://tryjuice.ai/platform , https://tryjuice.ai/platform/docs/quick-start , https://tryjuice.ai/platform/docs/agents , https://tryjuice.ai/platform/docs/playground , https://tryjuice.ai/platform/docs/errors-and-limits , https://tryjuice.ai/platform/docs/images-and-retention , https://tryjuice.ai/platform/skills/juice/SKILL.md , https://tryjuice.ai/terms , https://tryjuice.ai/privacy
- 二次: https://news.sulat.com/2026/12/05/juice-design-model/ , https://www.llmreference.com/model/juice-1
- Refero: https://styles.refero.design/ , https://styles.refero.design/design-md/design-md-for-ai-agents
- スキルとフォントのライセンスは本文の表と DESIGN.md に記載
