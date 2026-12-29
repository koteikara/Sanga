# 公開サイト入口ページの設計

確認基準日: 2026-12-30

状態: 実装済み。`public/index.html` が入口ページとして動いています（`assets/index.css`、`index-page.js`、
`index-nebula.js`、`index-motion.js`、`public/data/tools.json` 16件＝現役8・サポーター仲間のツール6・過去2）。
2026-09-08に、入口ページ以外の公開ページへ共通トップバーを足しました（「公開ページ共通のトップバー」）。
2026-10-14に、ツールカードの事前出力、ページ別OGP画像、canonical、`sitemap.xml` / `robots.txt`、
アクセス解析の入れ物を足しました（「描画方式とJavaScript無効時の扱い」「ページ共通のメタ情報」「検索エンジン向けのファイル」「アクセス解析」）。
2026-10-30に、`sitemap.xml` へ `lastmod` を足し、入口ページの見出しの下にホーム観戦ガイドの英語版・韓国語版への入口を置きました（「検索エンジン向けのファイル」「情報構造」）。
2026-11-13に、サンガ色（`--purple-base` と、年間スケジュール・ホーム観戦ガイド・アウェイ遠征ガイドの `accent`）をJリーグ公式ブランドガイド 2026/27 の Primary `#72246C` に合わせました（出典は `docs/source-and-license.md`）。タイムラインや予想スカッドなど、ツールごとの別色はそのままです。
2026-11-16に、ホーム観戦ガイドの英語版・韓国語版へ、訪日客向けの公式チケットリンクを2つ足しました（「情報構造」）。入口のカードは増やしていません。
2026-12-03に、現役のグリッドと ARCHIVE のあいだへ「サポーター仲間のツール」（`#community`）を足しました。別のサポーター（@sangasupporter）が運営する外部サイト2件への案内で、`tools.json` の `section` に3つ目の値 `community` を足しています（「情報構造」「`tools.json` のスキーマ」「検証」）。同じ日に、依頼者の判断でこの2件にも現役と同じ画面のサムネイルを載せました（当初は色面だけ）。
2026-12-06に、サポーター仲間のツールへ3件目として @oku10161 の「サンガスタジアム by KYOCERA 座席見え方シミュレーター」を足しました（依頼者の依頼。本人の了承を得て、同日16:01 JSTの本番デプロイで公開。「サポーター仲間のツール」）。
2026-12-24に、同じ @oku10161 の「京都サンガ歴代所属選手コピペツール」を4件目として足しました（依頼者の依頼。本人の了承は依頼者が得ています。「サポーター仲間のツール」）。
2026-12-29に、@sanga_data の「サンガスタジアム PREVIEW」（β版）を5件目として足しました（依頼者の依頼。本人の了承は依頼者が X の DM で得ています。「サポーター仲間のツール」）。
2026-12-30に、@misangakyoto の「Jリーグ移籍年表」の京都サンガのページを6件目として足しました（依頼者の依頼。本人から X の DM で掲載のリクエストをもらっています。「サポーター仲間のツール」）。
2026-12-05に、入口ページの ABOUT とフッターへ「お問い合わせ（Google フォーム）」と「プライバシーポリシー」のリンクを足し、`public/privacy.html` を作りました。フォームの URL は `tools/site-links.json` の1か所にだけ書き、`tools/build-seo.mjs` が HTML へ入れます（「お問い合わせとプライバシーポリシー」）。入口のカード（`tools.json`）は増やしていません。
同じ日に、クイズの計測の受け口（Cloudflare Worker）と送信ヘルパー `public/assets/quiz-events.js` を足し、`privacy.html` に「1-2. クイズの回答の集計」を足しました（「アクセス解析」）。Worker は同じ日の夜にデプロイし、確かめの1行だけを書きました（`docs/workers.md`）。さらに同じ日に、クイズのページ `career-quiz.html`（Career Path SANGA）を足し、ヘルパーを読むのはこのページだけです。同じ日の夜に、このページを白いカードの見た目に作り直し、結果をブラウザの中で画像にして共有できるようにしました（画像を描く `public/assets/career-quiz-share-image.js` も、読むのはこのページだけ）。入口のカード・`PAGES`・sitemap にはまだ載せていません（`noindex`。`docs/career-quiz.md`）。
2026-12-06に、Career Path SANGA（`career-quiz.html`）を現役のカードへ足し、`PAGES`（sitemap・canonical・OGP）にも入れて `noindex` を外しました（「情報構造」「サムネイル」）。ページ別の OGP 画像は `assets/ogp/career-quiz.jpg` です。
以降の見た目変更は、これまでどおりプロトタイプで確認してから入れます（`docs/ui-prototype-workflow.md`）。ただし2026-12-03のサポーター仲間のツールは例外です（「サポーター仲間のツール」）。

## 索引

| 知りたいこと | 節 |
| --- | --- |
| 何のための設計か | 目的と現状の問題 |
| 各ページから入口へ戻る導線 | 公開ページ共通のトップバー |
| 何を載せるか | 情報構造 |
| 別のサポーターの外部サイトの載せ方 | サポーター仲間のツール |
| お問い合わせのリンクとプライバシーポリシー | お問い合わせとプライバシーポリシー |
| データの形 | `tools.json` のスキーマ |
| どう描画するか | 描画方式とJavaScript無効時の扱い |
| メタ情報の方針 | ページ共通のメタ情報 |
| sitemap / robots | 検索エンジン向けのファイル |
| 訪問数の把握 | アクセス解析 |
| 背景の動きをどう作るか | 背景表現の実装方式 |
| 何を自動検証するか | 検証 |
| 進め方 | 実装の段取り |

## 目的と現状の問題

`public/index.html` は本番サーバーの `/` にあたる公開サイトの入口です。ところが現状は次の状態にあります。

```html
<title>京都サンガF.C. 年間スケジュール確認環境</title>
<p>GitHub Pagesで公開する本番反映前の確認用トップページです。</p>
```

訪問者が最初に見るページが「本番反映前の確認用」と自己紹介しています。GitHub Pagesを確認環境として使う方針は変わりませんが、`index.html` 自体は本番の入口であり、記述が実態と食い違っています。

導線も不足しています。公開しているページは5件ですが、`index.html` から辿れるのは2件だけで、求・譲ツール、スライド、2025シーズン日程は直URLでしか到達できません（`docs/production-inventory-audit.md`）。

この設計は、`index.html` を「各ツールへの入口」として作り直すためのものです。

## 位置づけ

* `public/index.html` は公開サイトの入口として、各ツールへの導線を提供する。
* 入口ページ以外の公開ページは、共通トップバーで入口へ戻れるようにする（2026-09-08追加）。
  ツール同士は直接リンクせず、行き来は入口ページを経由する。
* GitHub Pagesは引き続き本番反映前の確認環境として使う。入口ページもそこで確認する。
* 検証用プロトタイプへは導線を作らない（`docs/roadmap.md` の開発方針）。
* 非公式のファン作成物であることを入口で明示する。既存ページと同じ趣旨の表記を置く。

## 公開ページ共通のトップバー

2026-09-08時点。正本は `public/assets/topbar.css` です。

直URLで共有されたページに来た人が入口へ戻れないままだったため、入口ページ以外の公開ページに
同じ地のバーを置きました。中身は2つで、**アイコンは作成者のX**（入口ページと同じ）、
**`SANGA TOOLBOX` は入口ページ**へ向きます。

| ページ | 読み込む | アイコン | SANGA TOOLBOX |
| --- | --- | --- | --- |
| `sanga202627season.html` | `assets/topbar.css` | X | `index.html` |
| `squad.html` | `assets/topbar.css` | X | `index.html` |
| `timeline.html` | `assets/topbar.css` | X | `index.html` |
| `timeline-calendar.html` | `assets/topbar.css` | X | `index.html` |
| `away.html` | `assets/topbar.css` | X | `index.html` |
| `home.html` | `assets/topbar.css` | X | `index.html` |
| `home-en.html`、`home-ko.html` | `assets/topbar.css` | X | `index.html` |
| `sanga2025season.html` | `assets/topbar.css` | X | `index.html` |
| `sanga_slides.html` | `assets/topbar.css` | X | `index.html` |
| `TradePost/index-v1.html` | `../assets/topbar.css` | X | `../index.html` |
| `privacy.html` | `assets/topbar.css` | X | `index.html` |
| `career-quiz.html` | `assets/topbar.css` | X | `index.html` |

`index.html` は読み込みません。入口ページのバーは `assets/index.css` に自前で持っており、
ページ内アンカー（TOOLS / ARCHIVE / ABOUT）と背景の動きを止めるボタンを持つ点が違います。

### 画面に固定しない

**バーは通常のフローに置き、スクロールすればそのまま流れて消えます。**
2026-09-08の実機確認で「固定は邪魔になる場面が出てきそう」という判断があり、
それまでの `position: fixed` をやめました。固定をやめたことで次がまとめて要らなくなっています。

- 高さぶんを空けるための `body` の `padding-top`
- その計算に使っていた `--topbar-h` の宣言
- ダイアログや画像生成画面と重ね順を取り合わないようにする指定

`--topbar-h` を宣言しないため、SUPPORTER TIMELINEの貼り付き見出しは画面上端で止まります。
参照していた `assets/timeline.css` の `top` と `assets/timeline.js` の監視位置も削除済みです
（2026-09-08）。リポジトリ内に `--topbar-h` を使う場所はもうありません。

`assets/squad.css` にあった `--topbar-gap: 16px` は削除済みです（2026-09-08）。
リポジトリ内に `--topbar-gap` を使う場所はもうありません。

### 幅いっぱいに見せるための2つの指定

公開ページの `body` はページごとにばらばらで、そのまま置くと帯が本文の幅に縮みます。
`topbar.css` 側で吸収しています。

| 指定 | 効く相手 | 無いとどうなるか |
| --- | --- | --- |
| `margin-inline: calc(50% - 50vw)` | `body` に左右の余白があるページ（予想スカッド、スライド） | 帯がページの余白の内側に収まり、下の罫線が画面端まで届かない |
| `align-self: stretch` | 縦並びの flex で中央寄せしている `body`（予想スカッド、2025シーズン日程） | 帯が中身の幅（実測220px）に縮む |
| `body.topbar-row` の折り返し | 横並びの flex の `body`（年間スケジュールだけ） | 帯が本文の隣に並び、実測で幅220px・高さ2850pxの縦帯になる |

`body.topbar-row` は `public/sanga202627season.html` の `<body>` にだけ付けています。

`margin-inline` に `vw` を使うため、クラシックなスクロールバーを出すデスクトップブラウザでは
スクロールバーの幅ぶん横に溢れる可能性があります。スマートフォン最優先のため、そのままにしています。

### ページ側の上余白との折り合い

バーはページの `body` の中に置くので、`body` が上余白を持っているとその内側から始まります。
そろえるために、次の2ページは上余白を `body` から中身側へ移しました。

| ページ | 直し方 |
| --- | --- |
| `squad.html` | `assets/squad.css` の `body` から上余白20pxを外し、`.proto-title` で取る（2026-09-08） |
| `sanga_slides.html` | `body { margin: 20px }` を `margin: 0; padding: 0 20px 20px` にし、`table` の `margin-top: 10px` と `caption` の10pxで元と同じ20pxを保つ（2026-09-08） |

どちらも見た目の余白は変えていません。今後 `body` に上余白を持つページを足すときは、
同じように中身側へ移してください。

### 画像生成画面では隠す

年間スケジュールの画像生成画面は操作UIを隠す画面なので、`body:has(.phone.is-screenshot-mode)` で
バーも隠します。`:has()` が無いブラウザではバーが残りますが、生成画像の対象は
`[data-share-capture-target]` の中だけなので画像には入りません。

## 情報構造

ポートフォリオサイトの並べ方を採ります。参考にしたのは https://sato-takaaki.work/ の構成です（見た目のテイストは異なります）。

その構成の要点は3つです。

1. **見出しで区切らない。** 作品を等間隔のグリッドに流す。
2. **分類は見出しではなくカード下のテキストで示す。** 参考サイトは「ART DIRECTION , WEB DESIGN」のような短い分類タグだが、道具箱では `description` の1文をそのまま置く。分類より用途のほうが、訪問者が選ぶ助けになるため。
3. **一枚絵が主役。** 画面のスクリーンショットを色の面に載せ、その面の色が作品ごとの目印になる。

これを道具箱に置き換えると、作品＝ツールになります。訪問者は「何ができるページか」を、説明文より先に画面の絵で判断できます。

区分は3つです（2026-12-03から。それまでは現役と過去のページの2つ）。

| 区分 | `section` | 内容 | 掲載するもの |
| --- | --- | --- | --- |
| 現役 | `live` | 今使えるツール | Career Path SANGA、サポータータイムライン、年間スケジュール、予想スカッド、過密日程カレンダー、ホーム観戦ガイド、アウェイ遠征ガイド、求・譲 投稿フォーマット |
| サポーター仲間のツール | `community` | 別のサポーターが運営する外部サイト。このサイトの運営ではない | サンガスタジアム・座席案内メーカー、チャント練習（どちらも @sangasupporter）、サンガスタジアム by KYOCERA 座席見え方シミュレーター、京都サンガ歴代所属選手コピペツール（どちらも @oku10161）、サンガスタジアム PREVIEW（@sanga_data）、Jリーグ移籍年表（京都サンガ）（@misangakyoto） |
| 過去のページ | `archive` | 更新していないが残しているもの | 2025シーズン日程、選手が思う"サンガのみりょく" |

ページ上の並びは、現役のグリッド → サポーター仲間のツール（`#community`） → ARCHIVE（`#archive`）→ ABOUT → フッターです。
ABOUT の末尾とフッターに、お問い合わせ（Google フォーム）とプライバシーポリシーへのリンクを置きます（2026-12-05。「お問い合わせとプライバシーポリシー」）。どちらもツールではないので、カードにはしません。

以前は「主要ツール／補助ツール／過去のページ」の3区分でしたが、主要と補助を分ける見出しをやめました。3つしかないツールを2つの見出しで割ると、グリッドが細切れになって参考サイトの利点（等間隔に流れる一覧性）が消えるためです。用途の限定は説明文で表せます。

過去のページを載せるのは、直URLで共有されている利用者が戻ってこられるようにするためです。`ARCHIVE` の小見出しの下にまとめ、サムネイルの不透明度を落として、現役のツールと同じ強さでは見せません。

将来ツールが増えた場合（`docs/service-scope.md` のニュース連動カレンダーなど）は、現役のグリッドに足します。区分自体を増やす場合はこの文書を更新します（2026-12-03に `community` を足した。「サポーター仲間のツール」）。
2026-09-08に過密日程カレンダー（`calendar.html`）を現役へ足しました。並びは予想スカッドの次です。
2026-09-09にサポータータイムライン（`timeline.html`）を現役の先頭へ足しました。販売開始の締切がある唯一のツールで、見落とすと取り返しがつかないためです。サムネイルは初回の使い方を閉じた状態（`localStorage` の `sanga-timeline-tour-v2` を `done` にして）で撮ります。
2026-10-15にアウェイ遠征ガイド（`away.html`）を現役の末尾へ足しました。アフィリエイト（PR）を含むため、カードの説明文にも「PRを含みます」と書きます。日程ページ（timeline・年間スケジュール）からはリンクしません（2026-07-09の方針。`docs/hotels-operation-flow.md`）。
2026-10-16に現役の並びを、サポータータイムライン・年間スケジュール・予想スカッド・過密日程カレンダー・ホーム観戦ガイド・アウェイ遠征ガイド・求・譲 投稿フォーマットの順にしました（運営者の指定。観戦ガイド2つを並べ、求・譲を末尾へ）。ホーム観戦ガイドのサムネイルは、ページ上部に観戦ガイドの切り替えを足したので撮り直しました。
2026-10-16にホーム観戦ガイド（`home.html`）をアウェイ遠征ガイドの次へ足しました。考え方はアウェイ遠征ガイドと同じで、説明文に「PRを含みます」と書き、日程ページからはリンクしません。サムネイルはページの頭（行き方の欄）を撮っています。
2026-10-28にホーム観戦ガイドの英語版（`home-en.html`）と韓国語版（`home-ko.html`）を足しました。入口のカードは日本語版の1枚のままで、英語版へは日本語版の右上の「English」から辿ります。`sitemap.xml` と各ページの OGP は `tools/build-seo.mjs` の PAGES に足して生成しています（画像は日本語版と同じ）。
2026-10-30に、入口ページの見出し（`.hero`）の「公式サイトではありません」の下へ、英語版・韓国語版への入口（`.hero-lang`、「English Match Day Guide」「한국어 직관 가이드」）を置きました。ACL のホーム戦（浦項・全北）に来る韓国・英語圏の人が、入口から迷わず辿れるようにするためです。カードは増やしていません（`tools.json` は9件のまま）。アウェイ遠征ガイドの右上にも同じ2つの入口（`.lang-link`）を置いています。
2026-11-16に、英語版（`home-en.html`）と韓国語版（`home-ko.html`）の PR 表記の下（`.home-ticket`）へ、もともとあるクラブの英語チケット案内に加えて、チケットぴあの英語購入ページ（https://quick.pia.jp/kyotosanga_en/ ）と J.LEAGUE 公式の訪日客向けチケット案内（https://www.jleague.jp/en/special/clubtickets-lp/ ）を置いた。どちらも公式ページへのリンクで、アフィリエイトではない。入口のカードと日本語版には足していない。出典と確認日は `docs/source-and-license.md`、画面上の位置は `docs/hotels-operation-flow.md`。
2026-12-06に Career Path SANGA（`career-quiz.html`、サンガ選手の経歴クイズ）を現役へ足しました（依頼者「入り口ページも追加して用意しておこう」）。並びは現役の先頭です（依頼者「1番上に追加してね」）。それまで先頭だったサポータータイムラインは2番目になり、ほかの並びは変えていません（求・譲 投稿フォーマットは末尾のまま）。`accent` はクイズ自身の色 `#a8248c`（`career-quiz.css` の `--accent`）。説明文は「サンガ選手の経歴クイズ。学校とプロのクラブをヒントに、京都サンガに在籍した選手を四択で当てます。」です。

### サポーター仲間のツール

2026-12-03に足した区分です。同じ京都サンガのサポーターが運営する外部サイトを、運営者本人の了承を得て載せます。
最初の2件は @sangasupporter（X）のサイトです（依頼者 Kou、2026-12-03）。3件目の @oku10161 のサイトは、依頼者が本人の了承を得たうえで2026-12-06にマージし、同日の本番デプロイ（main `81056d8`）で出しました。マージと本番反映は、本人の最終確認のあとに行います。
本人の最終確認は、入口での見え方に加えて、カードに載せる画面のキャプチャも対象です。

| 掲載順 | 名前（サイト自身の題） | URL | 運営 | `accent` |
| --- | --- | --- | --- | --- |
| 1 | サンガスタジアム・座席案内メーカー | https://stadium-seat-guide.pages.dev/ | @sangasupporter | `#1d6b70`（青緑） |
| 2 | チャント練習 | https://sanga-chant.pages.dev/ | @sangasupporter | `#8a5a14`（黄土） |
| 3 | サンガスタジアム by KYOCERA 座席見え方シミュレーター | https://sites.google.com/view/sangastadium-view-4 | @oku10161 | `#3b3486`（藍） |
| 4 | 京都サンガ歴代所属選手コピペツール | https://sites.google.com/view/kyoto-sanga-players-copy | @oku10161 | `#8c3a4a`（えんじ） |
| 5 | サンガスタジアム PREVIEW | https://sanga-stadium-preview.sangafc-data.workers.dev/ | @sanga_data | `#2b5b84`（青） |
| 6 | Jリーグ移籍年表（京都サンガ） | https://j-iseki.app/kyoto/ | @misangakyoto | `#626b12`（オリーブ） |

並びは、本人が固定投稿で先に案内した座席案内メーカーを先にしています。3件目は2026-12-06に足したもので、足した順に後ろへ置きました。チャント練習は、サイトの既定ページの題が1曲の題（選手名入り）で、
ほかの曲にも切り替えられるため、一覧では「チャント練習」とだけ書きます。説明文は相手の meta をそのまま使わず、確認した事実からこちらで書いた1文です。

座席見え方シミュレーターは、依頼者が示した本人の告知投稿（https://x.com/oku10161/status/2128758391216672790 、2026-12-04）で、ツールのURL（Google サイト）と運営者を確かめました。
名前は告知の「サンガスタジアム座席シュミレータ」ではなく、ページ自身の題（`<title>`、2026-12-06確認）を使います。
説明文の「おおよその見え方」「最大4席を比べる」は、告知の「各席からの大体の見え方を再現」「最大4席の条件を固定し比較可」と、開いた画面から書いています。
`accent` は、相手サイトの紺と紫の画面になじみ、ほかのカード（現役の紫系、青緑、黄土）と見分けやすい藍にしました。
入口での見え方は、下書きPRに付けたスクリーンショット（幅1366・390、`docs/ai/screenshots/2026-12-06-community-seat-view/`）で確かめました。

歴代所属選手コピペツールは、依頼者が示した本人の告知投稿（https://x.com/oku10161/status/2134844753225408628 、2026-12-21）と、そこからリンクされた Google サイトで、ツールのURLと運営者を確かめました（2026-12-24）。座席見え方シミュレーターとは別のツールです。
名前はページ自身の題です。リンク先は、本人が案内している Google サイト（説明のページ）にしました。検索とコピーの画面は、そのページの「ツールを開く」から開く別のサイト（muse.ai）にあります。muse.ai の画面は、ログインしていない状態で、名前の検索欄と「名前をコピー」「名前（読み）をコピー」のボタンが出ることをPC幅で確かめました。スマホ幅の muse.ai の画面は確かめていません。
Google サイトのページには「ファンによる非公式ツールです」と書かれています。説明文に人数や件数を入れないのは、本人が随時更新すると案内しているためです。
`accent` は、並びの青緑・黄土・藍と見分けやすく、公式 Primary とも違うえんじにしました。
入口での見え方のスクリーンショットは `docs/ai/screenshots/2026-12-24-community-name-copy/`（幅1366・390）です。

サンガスタジアム PREVIEW は、依頼者が 2026-12-29 に X の DM で @sanga_data 本人から、β版の今の時点で載せることの了承と、正式版になったあとも同じ URL を使う予定であることの確認を得ています。@oku10161 の座席見え方シミュレーターとは別のツールなので、置き換えずに並べます。
名前はページ自身の題の前半です。ページには「非公式」「β」と「クラブ・施設の公式サービスではありません。」の表記があります（2026-12-29）。
β版の印を出す項目は `tools.json` に無いため、説明文に「β版」と書きます。版の番号は変わるので書きません。正式版になったら説明文の「β版の」を外します。
`accent` は、並びの青緑・黄土・藍・えんじと見分けやすく、公式 Primary とも違う青にしました。
入口での見え方のスクリーンショットは `docs/ai/screenshots/2026-12-29-community-stadium-preview/`（幅1366・390）です。

Jリーグ移籍年表（京都サンガ）は、依頼者が X の DM で、@misangakyoto 本人から 2026-12-29 23:07 JST に SANGA TOOLBOX への掲載のリクエストを、2026-12-30 01:05 JST に京都サンガのページ（https://j-iseki.app/kyoto/ ）とトップページ（https://j-iseki.app/ ）の案内を受けています。J1〜J3の60クラブを扱うサイトなので、リンク先は京都サンガのページにしました。歴代所属選手コピペツールとは別のツールなので、置き換えずに並べます。
名前は、サイトの題「Jリーグ移籍年表」に、京都サンガのページだと分かるよう「（京都サンガ）」を添えたものです。
リンク先は、ページ自身の canonical（クエリ・フラグメントなし）です。開いたあとにページのスクリプトがアドレス欄の表示を年つきのURLへ書き換えますが、`href` には使いません。
ページには、記事がない選手は京都を離れたあとの経歴がわからない旨の注記があります（2026-12-30）。そのため、説明文に「すべての選手」や「完全網羅」とは書きません。人数や年の範囲も変わりうるので入れません。
`accent` は、並びの青緑・黄土・藍・えんじ・青と見分けやすく、公式 Primary とも違うオリーブにしました。
入口での見え方のスクリーンショットは `docs/ai/screenshots/2026-12-30-community-j-iseki/`（幅1366・390）です。

**現役のグリッドに混ぜない理由。** 入口は「このサイトの道具」の一覧として作っており、作成者は左上のアイコン・ABOUT・@kou_osakacity で示しています。
混ぜると、別の人が運営する外部サイトを見分けにくくなります。ARCHIVE が既に見出しで区分しているので、その延長で節を一つ足しました。

カードの出し方:

* 節の見出しは「COMMUNITY」（小さな欧文）と「サポーター仲間のツール」。すぐ下に「同じ京都サンガのサポーターが運営している、別のサイトです。SANGA TOOLBOX の運営ではありません。」
* 色面の左上に「外部サイト」のバッジ。説明文を読まなくても、リンク先がこのサイトではないと分かるようにする。右下にこちらで描いた矢印（SVG）を置く。
* サムネイルは現役と同じく、色面（4/3）の上にスマホ画面のキャプチャを載せる（2026-12-03。依頼者「キャプチャ有りのリンクの方がいい」）。
  キャプチャは**こちらで公開ページを開いて撮ったもの**だけを使い、相手サイトのロゴ・ファビコン・og 画像・HTML はリポジトリに入れない。
  最初は色面だけ（5:2）にしていたが、やめた。撮る位置は下の「サムネイル」。
* 画像の `alt` は空にせず、`tools.json` の `thumbAlt`（「座席案内メーカーの画面」「チャント練習の画面」「座席見え方シミュレーターの画面」「歴代所属選手コピペツールの画面」「サンガスタジアム PREVIEWの画面」「Jリーグ移籍年表（京都サンガ）の画面」）を出す。
  現役・ARCHIVE は隣のツール名が説明になる装飾として `alt=""` のまま。別の人のサイトの画面なので、何の画面かを伝える。
  `thumbAlt` はデータに持つ（生成側で名前から作ると、長い題のときに冗長になるため）。
* 「外部サイト」のバッジと右下の矢印は、キャプチャより前に出す（`z-index: 1`）。
* カードの外（同じ `<li>` 内）に「運営: @sangasupporter」のように運営者のハンドルを置き、そのXのプロフィール（https://x.com/sangasupporter など）へ。表示名は変わりうるので出さず、ハンドルで揃える。
  `<a>` は入れ子にできないため、ツールへのリンク（色面・名前・説明・バッジ）と運営者のリンクを分けている。
* ツールのURL・運営者のURLのどちらも、作成者のXリンクと同じ `target="_blank" rel="noopener noreferrer"`。`nofollow`・`sponsored`・`ugc` は付けない（広告ではなく、了承のある案内のため）。
  読み上げ用に「（新しいタブで開きます）」を `.visually-hidden` で添える。
* URLは https のみで、クエリ（`utm_` など）やフラグメントを付けない。アフィリエイトにしない。
* 相手サイトは `sitemap.xml` に入れない（`PAGES` は自サイトのページだけ）。入口の `title`・`description`・OGP も変えていない。相手サイトの閲覧をこちらで数える仕組みは置かない。
* ABOUT に「一覧の「サポーター仲間のツール」は、別のサポーターが運営する外部サイトへの案内です。」を足した。
* ホーム観戦ガイドの英語版・韓国語版（`home-en.html` / `home-ko.html`）には案内を足していない。入口の翻訳ではなく観戦ガイドのため。座席案内メーカーは多言語だが、ガイドへ足すかは別判断。

上部ナビの「COMMUNITY」（`#community`、TOOLS と ARCHIVE の間）は**幅560px以上だけ**に出します（`.topbar-nav-wide`）。
TOOLS・ARCHIVE・ABOUT と動きの切り替えに足すと、実測で幅430pxでも28px、390pxで60px、320pxで90pxページが横に溢れました（2026-12-03、Chromium）。
足す前も320pxでナビ249px／使える幅250pxと余裕がなく、字間を詰めても390pxに収まらないため、スマートフォン幅では項目を出さず、
現役のグリッドのすぐ下にある節へスクロールで辿る形にしました。

**プロトタイプを別PRにしなかった例外。** 既存のグリッドに節を一つ足すだけで、確認する相手が掲載される本人、確認物が入口の実ページの絵だったため、
`experiments/` のプロトタイプは作らず、下書きPRに入口ページのスクリーンショット（幅1366・390、`docs/ai/screenshots/2026-12-03-community-tools/`）を付けて確認しました。

### サムネイル

`live` と `archive` のツールは、各ツールを実際にブラウザで開いて撮ったスクリーンショットを使います。作り絵ではなく実物を出すのは、入口の絵と遷移先が食い違わないようにするためです。

* 撮影幅はスマホ相当（430×880）。ツールがスマホ前提であることを絵でも示す。
* 出力は WebP、344×704、品質0.82。1枚あたり約14〜44KB（2026-12-03時点の11枚で合計約290KB）。
* そのツールらしさが一番出る位置まで送ってから撮る（予想スカッドならピッチ）。
* 撮り直しの手順は `docs/ui-prototype-workflow.md` に置く。ツールの見た目を変えたら撮り直す。

Career Path SANGA は、出題の画面を撮ります（2026-12-06）。設定の画面ではクイズらしさが出ないためです。ヒントを「学生時代＋プロ」、対象を「全員」にして「はじめる」を押し、閉じた行のうち2つ目（最初の問ではプロ1）を開いた状態で、ページの先頭を撮ります。開いた行と「タップで開く」の行が並び、下に四択が見えます。乱数は固定し、サイトの外への通信（アクセス解析）は止めて撮りました。

`community`（外部サイト）も同じ条件で撮ります（2026-12-03）。初期状態のまま撮り、こちらで席や名前・得点を入れて画面を作りません。

| ツール | 撮る位置 | 撮影時だけの操作 |
| --- | --- | --- |
| サンガスタジアム・座席案内メーカー | 見本の案内（`.preview`）がビューポート上端付近に来るまで送る（2026-12-03は先頭から約2050px、ジェフ千葉戦・N7ブロックの「座席のご案内」）。ページ先頭は入力欄だけで、案内の見本が入らない | なし |
| チャント練習 | ページ先頭（題・曲の切替・音程バー・点数欄・「歌って採点」） | YouTube 系（`youtube.com`・`youtube-nocookie.com`・`youtu.be`・`ytimg.com`・`googlevideo.com`・`ggpht.com`）へのリクエストを止め、お手本の動画欄 `section.video` を `display: none` にする。第三者の動画フレームや、読み込みを止めただけの黒い枠を写さないため。公開ページは変えない |
| サンガスタジアム by KYOCERA 座席見え方シミュレーター | ページ先頭（Google サイトの題の帯、3Dビュー、列のスライダー、座席図の上部）。ページ自体はスクロールせず、3Dビューと座席図は埋め込みの枠の中にある。開いたときの席（W9 12列）のまま撮る（2026-12-06） | Google のログ送信（`play.google.com/log`）を止める。WebGL を使うので、ヘッドレスの Chromium は SwiftShader（`--use-gl=swiftshader`）で描画して、10秒待ってから撮る |
| 京都サンガ歴代所属選手コピペツール | リンク先の Google サイトのページ先頭（題、説明、「ツールを開く」、使い方、参照元）。「ツールを開く」の先の muse.ai の画面は、リンク先と絵が食い違うので使わない（2026-12-24） | なし。撮影に使ったブラウザは表示幅を500pxより狭くできず、ほかの5枚と違い表示幅500×992で撮って、右端のスクロールバーを除いて切り出した。Google のログ送信も止めていない |
| サンガスタジアム PREVIEW | ページ先頭（題、「座席を選ぶ」などのタブ、3Dビュー、ブロック・列・番の選択）。スクロールはしない。開いたときの席（W9 10列 10番）のまま撮る（2026-12-29） | 相手サイトの集計（`https://sanga-stadium-stats.sangafc-data.workers.dev/_count`）へのリクエストを、ページを開く前から止める。WebGL を使うので、座席見え方シミュレーターと同じく SwiftShader（`--use-gl=swiftshader`）で描画し、15秒待ってから撮る |
| Jリーグ移籍年表（京都サンガ） | 先頭から460px送る。貼り付いた年のタブの下に、年の目盛りと移籍の図の全体が入る位置（ページ先頭は題と案内が占め、図がほとんど入らない。依頼者が、送らない・240px・460pxの3案から選んだ）。開いたときの年（2016年）のまま撮り、入力やタップはしない（2026-12-30） | Cloudflare Web Analytics（`static.cloudflareinsights.com`、`cloudflareinsights.com`、`/cdn-cgi/rum`）へのリクエストを、ページを開く前から止める。図のデータ `https://j-iseki.app/kyoto.json` は止めない。図の動きが終わるよう、読み込みのあと10秒待ってから撮る。WebGL は使わない |

コピペツールを除く5件は、撮影でこちらの閲覧が相手の集計に入らないよう、解析用の送信（Cloudflare Web Analytics のビーコン、チャント練習の `/hit`、座席見え方シミュレーターでは Google のログ送信、サンガスタジアム PREVIEW の `/_count`）も止めて撮りました。

## お問い合わせとプライバシーポリシー

2026-12-05時点。お問い合わせは Google フォームで受け付け、このサイトからは**ふつうのリンクを置くだけ**にしています
（運営者の決定、2026-12-01。自前のフォームと Worker・Turnstile・メール送信はやめた）。
TOOLBOX のページに Google のスクリプト・`iframe`・フォントなどは読み込みません。リンクを押すまで、Google へは何も送りません。

| 置き場所 | 中身 |
| --- | --- |
| `public/index.html` の ABOUT の末尾 | 「お問い合わせ（Google フォーム）」と「プライバシーポリシー」のリンク、その下に「このサイトの外（Google）へ移動します」の注記 |
| `public/index.html` のフッター | 同じ2つのリンク |
| `public/privacy.html` | プライバシーポリシー。「6. お問い合わせ」にもフォームへのリンク |

### フォームの URL は1か所にだけ書く

- 正本は `tools/site-links.json` の `contactFormUrl`（2026-12-05に運営者から受け取った公開用の短縮 URL）。HTML に URL を手で書かない。
- HTML 側は `data-site-link="contact-form"` を付けた `<a href="#">` を置く。`npm run generate:seo`（`fix:asset-versions` からも呼ぶ）で `tools/build-seo.mjs` が `href` を書き換える。
- 受け付ける形は `https://forms.gle/…`（英数字だけ）か `https://docs.google.com/forms/d/e/…/viewform` の2つだけ。Google がコピー時に付ける `?usp=…` は外して保存する。編集用の URL（`/edit`）、`http:`、ほかのクエリやドメインは受け付けない。
- `npm run check:seo`（`build-seo.mjs --check`）は次のとき落ちる。
  - `contactFormUrl` が空、または上の形に合わない（「tools/site-links.json の contactFormUrl が未設定か、形が違います」）。未設定のまま本番に出さないため。値そのものはログに出さない。
  - HTML の `href` が `contactFormUrl` と違う（「node tools/build-seo.mjs を実行してください」）。
  - `data-site-link` が `<a>` 以外に付いている、知らない名前になっている、`href` が無い、`target="_blank" rel="noopener noreferrer"` が無い。
- 生成（`--check` なし）は、`contactFormUrl` が空か形が違えば `href="#"` のままにして警告を出す。
- リンクは新しいタブで開く。サイトの外（Google）へ移ることを「お問い合わせ（Google フォーム）」のラベルで示し、読み上げには「（新しいタブで開きます）」を `.visually-hidden` で渡す。ABOUT の X と同じ書き方。

### フォーム側の設定（Google の管理画面）

フォームの設定はリポジトリの外（サイト運営用の Google アカウント）にあり、リポジトリからは確かめられません。
2026-12-01 の作成手順（`docs/archive/instructions/kou-google-form-setup.md`）では、`public/privacy.html` の「2. お問い合わせ」に
合わせて次のように設定しました。設定を変えるときは Google の画面で確かめ、`privacy.html` も同じ PR で直します。

- メールアドレスを収集しない（ログインを求めない）。「回答を 1 回に制限する」もオフ。返信先は任意の質問として聞く。
- 「結果の概要を表示する」はオフ（ほかの人の回答が見えないようにする）。
- 質問は「お問い合わせの種類」「内容」「返信先のメールアドレス（任意）」「対象ページの URL（任意）」の4つ。名前の欄は作らない。
- 回答はスプレッドシートにつながない（消す場所を1か所にする）。新しい回答はメールで通知する。
- 共同編集者を足さない（足すと、その人も回答を全部見られる）。
- 古い回答の消し方と、迷惑な送信が続いたときの段階的な対処（最小文字数を足す → 受付を止める → フォームを作り直して
  `tools/site-links.json` の URL を差し替える）は、同じ手順書の §7・§8 にあります。画面の名前は 2026-12-01 時点のものです。

### プライバシーポリシー（`public/privacy.html`）

- **書くのは、本番に出た時点で実際に動いているものだけ。** 外部への送り先や、集める情報を足し引きする PR では、このページも同じ PR で直す。
- 2026-12-05時点の中身: アクセス解析（Cloudflare Web Analytics）、クイズの回答の集計（Cloudflare Workers Analytics Engine。クイズ「Career Path SANGA」のページ）、お問い合わせ（Google フォーム）、提携リンクと画像（楽天トラベル、A8.net）、地図と写真（OpenStreetMap、Wikimedia Commons）、ブラウザに保存する情報（localStorage）、外部へ送られる情報の一覧、変更。運営者表記は「Tesaguri」。
- 最終更新日は**デプロイする日（Asia/Tokyo）**にする。決まるまでは `［未定: …］` の文字で置き、`tools/check-static-assets.mjs` が `public/` の HTML に `［未定` が残っていれば落とす（「privacy.html の最終更新日が未定のまま」）。デプロイを頼まれたら、その日の日付に置き換えて `node tools/build-seo.mjs` を実行し、`npm run check` を通し、`rg "［未定" public` が0件になったことを確かめてからマージ・デプロイする。
- 「3-2. 地図と写真」の送り先は、OpenStreetMap（`www.openstreetmap.org` の埋め込みと、そこから読む `tile.openstreetmap.org` の地図画像）と Wikimedia Commons（`upload.wikimedia.org`、ホーム観戦ガイドの観光スポットと名産の写真6枚。2026-12-05時点）。
- 計測の節「1-2. クイズの回答の集計（Cloudflare Workers Analytics Engine）」と、「5.」の表の「Cloudflare（Workers Analytics Engine）」の行を足した（2026-12-05）。記録する項目、記録しないもの、送り先（`sanga-quiz-events.koteikara.workers.dev`）、保持3か月を書いている。クイズのページが無いあいだは「準備中」の一文を置いていたが、クイズのページを出す PR（Q3、2026-12-05）で外し、クイズの名前（Career Path SANGA）とページ（`career-quiz.html`）を書いた。同じ日に、「1-2」の最後へ「結果の画像は、お使いのブラウザ（端末）の中で作り、このサイトや外部のサーバーへは送りません。」の 1 文を足した（結果の画像のシェア）。`quiz_finished`（1回の合計点など）の項目は Q4 で足す。「1. アクセス解析」の文面は変えない。
- 形は既存の読み物のページ（`timeline-calendar.html`）に合わせ、暗い地に白い紙の面で本文を置く。CSS は `assets/privacy.css` だけで、`timeline.css` は読まない。スクリプトは `assets/analytics.js`（全ページ共通）だけ。
- `tools/build-seo.mjs` の `PAGES` に載せている（OGP は共通画像、`priority` 0.3）。入口のカードには載せない。

### Google の配信元を読まないことの検査

`tools/check-static-assets.mjs`（`check:static`）は、`public/` の HTML・CSS・JavaScript が Google の配信元
（`google.*`、`gstatic.com`、`googleapis.com`、`googleusercontent.com`、`googletagmanager.com`、`google-analytics.com`、`forms.gle`、`goo.gl`）から
読み込んでいれば落とします。メッセージは「TOOLBOX のページから Google のスクリプトや埋め込みを読まない（お問い合わせはリンクだけ）」です。

- 見るもの: HTML の `src` / `srcset` / `<link href>` / `<object data>` / `<form action>`、HTML と CSS の `@import`・`url()`、JavaScript で `src` に入れる・`fetch` する文字列。
- 見ないもの: `<a href>`。移動するだけで、押すまで通信しない。観戦ガイドの「大きな地図で見る（Googleマップ）」などのリンクはこれにあたる。

## `tools.json` のスキーマ

入口ページに載せるツールは `public/data/tools.json` で管理します。ツールの追加・削除・文言変更をHTMLの編集なしで行えるようにするためです。

### 項目

| キー | 型 | 必須 | 内容 |
| --- | --- | --- | --- |
| `id` | 文字列 | 必須 | ツールの識別子。英小文字とハイフン。一意 |
| `name` | 文字列 | 必須 | 入口ページに出す名前。ページの `<title>` と揃える必要はなく、一覧で分かりやすい表記にする |
| `description` | 文字列 | 必須 | 1文の説明。何ができるページかを書く |
| `href` | 文字列 | 必須 | `live` / `archive`: `public/` からの相対パス。同一サイト内のみ。`community`: `https://` で始まる外部の絶対URL（下記） |
| `section` | 文字列 | 必須 | `live` / `community` / `archive` のいずれか。上記の3区分に対応する |
| `thumb` | 文字列 | 必須（`community` も） | サムネイル画像への相対パス（`public/` 内の実在するファイル。外部URLは不可。`community` もこちらで撮った画面を置く） |
| `thumbAlt` | 文字列 | `community` だけ必須（ほかの区分には書けない） | サムネイルの `alt`。何の画面かを書く（例「チャント練習の画面」）。現役・ARCHIVE は `alt=""` |
| `accent` | 文字列 | 必須 | サムネイルの背景に敷く色。`#rrggbb`。年間スケジュール、ホーム観戦ガイド、アウェイ遠征ガイドは京都サンガF.C.の公式 Primary `#72246C`（`index.css` の `--purple-base`。実装ファイルでは小文字の `#72246c`）。それ以外のツールは、それぞれの目印色。`community` には公式 Primary を使わない（検証で弾く） |
| `operator` | オブジェクト | `community` だけ必須（ほかの区分には書けない） | 運営者のX。`handle`（先頭の `@` を付けないハンドル）と `profileUrl`（`https://x.com/` + ハンドル。`twitter.com` にしない） |

### JSONの形

```json
{
  "updatedAt": "2026-08-26",
  "tools": [
    {
      "id": "season-schedule",
      "name": "年間スケジュール",
      "description": "2026/27シーズンの試合日程を確認し、参戦予定を保存できます。",
      "href": "sanga202627season.html",
      "thumb": "assets/thumbs/season-schedule.webp",
      "accent": "#72246C",
      "section": "live"
    }
  ]
}
```

`community` の例:

```json
{
  "id": "stadium-seat-guide",
  "name": "サンガスタジアム・座席案内メーカー",
  "description": "サンガスタジアムの席を選ぶと、入場口の場所と座席図を A4 1枚の PDF にできます。",
  "href": "https://stadium-seat-guide.pages.dev/",
  "thumb": "assets/thumbs/stadium-seat-guide.webp",
  "thumbAlt": "座席案内メーカーの画面",
  "accent": "#1d6b70",
  "section": "community",
  "operator": { "handle": "sangasupporter", "profileUrl": "https://x.com/sangasupporter" }
}
```

`community` の `href` の規則: `https://` で始まる絶対URL。クエリ（`?`）・フラグメント（`#`）・認証情報・`http://`・`//` 始まりは不可。
自サイト（`sangasanga.stars.ne.jp`、確認環境の `koteikara.github.io`）も不可（自サイトのページは `live` / `archive` に相対パスで書く）。

### 決めたこと

* 掲載順は配列の順序に従う。並べ替え用の項目は持たない。順序を変えたいときは配列を並べ替える。
* `section` は固定の3値（`live` / `community` / `archive`）にする。自由な文字列にすると表示側が壊れるため、検証で弾く。表示は `section` で切り出すので配列の位置は描画に影響しないが、人が読んで分かるよう `community` は現役のあと・過去の前に置く。
* 正本は `tools.json` の `tools` 配列ひとつ。外部サイトのために別ファイルへ割らない。
* サムネイルは持つ。当初は「決まってから足す」としていたが、ポートフォリオ型の構成では絵が主役になるため必須にした。`community` も必須（2026-12-03に省略可をやめた）。
* `description` はカードに出す。短い分類タグも試したが、道具箱では「何ができるページか」のほうが選ぶ助けになるため、1文の説明に統一した。
* 個人メモ、運用者メモ、認証情報は含めない（`AGENTS.md`）。

## 描画方式とJavaScript無効時の扱い

ツールの正本は `tools.json` のままです。データ変更だけでツールを追加できる形は変えていません。

カードのHTMLは `tools/build-seo.mjs` が `tools.json` から組み立て、`index.html` の
`<!-- tools:begin -->` と `<!-- tools:end -->` の間に書きます（2026-10-14から）。
JavaScriptを動かさない検索エンジンにも、JavaScriptが無効な人にも同じ一覧が見えるようにするためです。

* `index-page.js` は事前出力されたカードがあればそれを使い、スクロールに合わせた出現演出だけを付ける。
* 事前出力が無いときの組み立て（`index-page.js` の `render()`）も `tools/build-seo.mjs` の `card()` と同じ構造にする。現役のグリッドは `section` が `live` のものだけで、`community` は `#community` の節、`archive` は `#archive` の節に出す。
* 出現演出でカードを隠すのは、JavaScriptが `reveal-ready` を付けたときだけ。JavaScriptが無効でもカードは見えたまま。
* `tools.json` を変えたら `npm run generate:seo`（`npm run fix:asset-versions` からも呼ばれる）でカードを書き直す。
  書き忘れは `npm run check:seo` が検出する。

以前は `<noscript>` に現役ツールの素のリンク一覧を書き、JavaScriptで `tools.json` から描画していました。
事前出力で同じ役目を果たせるうえ、JavaScript無効時に一覧が2回出てしまうため、`<noscript>` は外しました。
`index-page.js` には、事前出力が無いHTMLのときだけ `tools.json` から組み立てる従来の処理を残しています。

`tools.json` を読むときの読み込みパスは既存ページと同じく、絶対パスと相対パスの順で試します。本番サーバーとGitHub Pagesでルートが異なるためです（`public/assets/squad-builder.js` と同じ方式）。バージョンクエリも既存ページに合わせて付けます。

## ページ共通のメタ情報

現状は `TradePost/index-v1.html` に `description`、`squad.html` に favicon があるだけで、OGPはどのページにもありません。SNSで共有されたときの見え方が揃わないため、全公開ページで揃えます。

| 項目 | 方針 |
| --- | --- |
| `description` | 全ページに置く。そのページで何ができるかを1文で書く。原則として入口ページの `tools.json` の `description` と同じにする（例外は後述） |
| favicon | `squad.html` にあるSVGデータURIを全ページで共有する。外部ファイルにはせず、現状の方式を踏襲する |
| `og:title` / `og:description` | 各ページの `<title>` と `description` に合わせる |
| `og:type` | `website` |
| `og:url` | 本番の公開URL |
| `og:image` | 主要8ページはページ別の画像（`assets/ogp/*.jpg`）、入口ページとアーカイブ2ページとプライバシーポリシーは共通の `assets/ogp.jpg`。いずれも1200×630。`twitter:card` は `summary_large_image` |
| `og:image:alt` | 画像に描いた文字と合わせる |
| canonical | `og:url` と同じ本番URL |

`og:image`、`og:image:alt`、`og:url`、canonical は `tools/build-seo.mjs` の `PAGES` の表が正本です。
ページのHTMLを手で直しても、次の生成で表の値に戻ります。

### OGP画像

`experiments/site-index/ogp-source.html` を1200×630で描画し、JPEG品質88で書き出しています。PNGだと452KBになりますが、見た目の差が分からないままJPEGで53KBに収まります。

入口ページとアーカイブ2ページはこの共通画像です。

主要ページ（タイムライン、カレンダーで受け取る、年間スケジュール、予想スカッド、過密日程カレンダー、求・譲）は
ページ別の画像にしました（2026-10-14）。2026-10-15にアウェイ遠征ガイド、2026-10-16にホーム観戦ガイドを足し、いまは8ページです。共通画像の背景と2体のキャラクターを土台にし、
左にキャラクター、右にページ名と1行の説明を置いています。ページごとの違いは、`tools.json` のカード色に寄せた
アクセントの線と背景の差し色です。クラブの紋章やマークは使わず、このサイトのキャラクターと文字だけで作っています。

| 画像 | 型 | 生成 |
| --- | --- | --- |
| `assets/ogp.jpg` | `experiments/site-index/ogp-source.html` | ヘッドレスブラウザで撮影（手作業） |
| `assets/ogp/*.jpg` | `tools/ogp/ogp-page.html` | `node tools/ogp/make-ogp.mjs` |

ページ別画像の文言と色は `tools/ogp/make-ogp.mjs` の `PAGES` にあります。文言を変えたら再実行して画像をコミットし、
`tools/build-seo.mjs` の `alt` も合わせます。文字は Google Fonts の Noto Sans JP を読むため、ネットにつながる環境で実行します。
Playwright はプロジェクトの依存ではないので、見つからないときは `PLAYWRIGHT_MODULE` で場所を指します。
画像のURLに版数は付けていません。差し替えてもSNS側のキャッシュがしばらく古い画像を出すことがあります。

共通画像を作り直すときは、元のHTMLを編集してヘッドレスブラウザで撮り直してください。手順は `docs/ui-prototype-workflow.md` のサムネイル撮り直しと同じ考え方です。

適用したのは `tools.json` に載っている5ページと入口ページです。`sanga2025.html` は `sanga2025season.html` への3秒リダイレクトだけのページなので対象外にしました。滞在する先ではなく、共有される想定もありません。

`description` は原則 `tools.json` の文言と同じにします。入口のカードとページのメタで別々の文を持つと、片方だけ古くなるためです。

ただし `TradePost/index-v1.html` は例外で、元からあった文をそのまま残しています。カードの文より情報量があり、検索から来る人に向いているためです。**カードは一覧で読ませる短い文、ページのメタは検索・共有向けの文と、役割が違う場合があります。** 同じにできない理由があるときは、この文書に書き足してください。

`timeline.html` と `squad.html` も例外です（2026-12-24から）。Search Console で「京都サンガ チケット販売スケジュール」と
フォーメーション・スタメン系の検索語は表示されるのにクリックが少なかったため、`<title>`・`og:title`・`description` を検索される言葉に合わせました。
`tools.json` のカードの文とページの見出しは変えていません。文言を直すときは次を守ります。

* `timeline.html` のタイトルは「SANGA SUPPORTER TIMELINE｜京都サンガ チケット販売スケジュール（非公式）」（2026-12-24 運営者の決定）。公式の販売ページと同じ言葉が入るので「（非公式）」を外さない。末尾は検索結果で切れることがあるため、`description` の最初の文にも「非公式」を入れる。販売開始日と応募締切は `description` で伝える。
* `squad.html` は、こちらがスタメンを予想して載せているページに見えないよう、「予想を作る」道具だと分かる言い方にする。
* `timeline.html` の `og:description` は、共有向けに前からある別の文（特典チケットとカレンダーに触れる）のまま。

## 検索エンジン向けのファイル

`public/sitemap.xml` と `public/robots.txt` は `tools/build-seo.mjs` が `PAGES` の表から生成します。
手で編集しません。載せるのは入口ページ、主要8ページ、ホーム観戦ガイドの英語版・韓国語版、アーカイブ2ページ、プライバシーポリシーの計14ページ（2026-12-05時点）で、`priority` も表で決めます。
`robots.txt` はすべて許可し、`sitemap.xml` の場所だけを示します。

各ページの `lastmod`（2026-10-30から）は、ページの中身が変わった日（JST）です。`tools/build-seo.mjs` が各ページのHTMLの指紋
（`?v=` の版数を除いた sha256 の先頭12桁）と日付を `tools/seo-lastmod.json` に持ち、指紋が変わったときだけ日付をその日にします。
版数だけが変わる自動の取り込み（`hotels-sync.yml`・`ticket-sales-sync.yml`）では日付は動きません。チケットの取り込みは
`sitemap.xml` をコミットしないので、版数で日付が動くとCIが落ちるためでもあります。手でページを直したら `npm run fix:asset-versions`
（または `npm run generate:seo`）で `sitemap.xml` と `tools/seo-lastmod.json` を一緒に更新してコミットします。
最初の日付は、今回変えたページ（入口・ホーム観戦ガイド3ページ・アウェイ遠征ガイド）が2026-10-30、ほかは各ページの最後のコミット日です。

ページを足す・外すときは `PAGES` の表を直し、`npm run generate:seo` を実行します。

## アクセス解析

`public/assets/analytics.js` を全公開ページ（`PAGES` の14ページ。2026-12-05時点）の `<head>` から `defer` で読みます。読まないのは、リダイレクトだけの `sanga2025.html` と Search Console の確認用ファイルです。
Cloudflare Web Analytics を使い、Cookie を使わず個人を特定しない集計だけを行います。

* `TOKEN` が空のあいだは何も送らない。2026-10-15にトークンを設定した（Cloudflare 側のサイト名は `sangasanga.stars.ne.jp`）。トークンはページに公開される値で、秘密情報ではない。
* 入口ページの ABOUT に「Cookie を使わないアクセス解析（Cloudflare Web Analytics）を使っています。」と書いている。送る情報と送り先は `privacy.html` の「1. アクセス解析」に書いている。
* 本番のホスト（`sangasanga.stars.ne.jp`）以外では送らない。GitHub Pages の確認環境や手元の数字は混ざらない。
* 有効にする手順はファイル冒頭のコメントにある。トークンを入れたら `npm run fix:asset-versions` を実行し、本番反映する。

これとは別の系統で、クイズの回答とシェアボタンの押下だけを Cloudflare Workers Analytics Engine に数えます（2026-12-05に受け口と送信ヘルパーを用意。`docs/quiz-events.md`）。数えるのは「何問目に、正解・不正解・スキップ」「どのシェアボタンを押したか」などの決まった値だけで、Cookie もブラウザへの保存も使いません。送信ヘルパー `public/assets/quiz-events.js` を読むのはクイズのページだけで、ページビューは数えません（ページビューは上の Web Analytics のまま）。本番のホスト以外では送りません。送り先と記録する項目は `privacy.html` の「1-2. クイズの回答の集計」に書いています。

## 背景表現の実装方式

入口ページの背景に、紫の霧が流れる表現（ネビュラ）を置きます。実装は**生のWebGLによるフルスクリーン・フラグメントシェーダー**とし、ライブラリを使いません。

### ThreeUIを検討した結果

同じ表現を提供する [ThreeUI](https://github.com/MengTo/threeui)（MIT）を検討しました。採用しない判断です。

| 調べたこと | 結果 |
| --- | --- |
| パッケージ規模 | `@designcodeio/threeui` は展開後52MB、684ファイル |
| 依存 | `three@0.128` と `three@0.165` を別名で同梱し、さらに peer で `three>=0.149` を要求する。実質3系統 |
| 前提 | React 18/19 と Vite。script タグでは動かない |

このリポジトリはビルド工程を持たず、`package.json` に依存パッケージがありません。入口ページのためだけにReactとビルドを導入すると、スタックが二分し、安定させたばかりのFTP同期にも生成物の扱いを足すことになります。

一方でThreeUIの実装を読むと、**描画本体はcanvasを受け取って `{resize, render, dispose}` を返す素のTypeScript**で、Reactは `useEffect` とObserverを繋ぐ薄い器でした。フレームワークは表現に必須ではありません。

さらに、ネビュラは画面いっぱいの四角形に1枚のフラグメントシェーダーを描くだけの表現です。シーングラフ、カメラ、ジオメトリといった three.js の機能に出番がありません。three.js を同梱すると357KB（gzip 127KB）増えますが、得られるものがないと判断しました。

| 方式 | 追加サイズ | ビルド | 依存 |
| --- | --- | --- | --- |
| ThreeUI | 配信数百KB | 必要 | React、three×3 |
| three.js を同梱 | 357KB（gzip 127KB） | 不要 | three |
| 生WebGL（採用） | 約8KB | 不要 | なし |

### 満たすこと

* **進行的強化として実装する。** WebGLが使えない環境、初期化に失敗した場合は、CSSの背景をそのまま見せる。入口ページの導線が消えないことを最優先にする。
* `prefers-reduced-motion: reduce` では1枚だけ描いて静止させる。真っ暗にしない。
* 画面外・別タブでは描画を止める。
* 画素密度は2倍で頭打ちにする。フラグメントシェーダーの負荷は面積に比例する。
* 文字の可読性を落とさない。ビネットと配色で背景の明るさに上限をかける。

## 検証

`npm run check:static` から実行します。検証コマンドは `package.json` に集約し、ワークフローYAMLへ直接書きません（`AGENTS.md`）。

`tools/validate-tools.js`（新規）で次を確認します。

* `id` が一意で、英小文字とハイフンのみ。
* `section` が `live` / `community` / `archive` のいずれか。
* `live` / `archive` の `href` が `public/` 配下に実在する。**リンク切れをここで落とします。** ページを削除・改名したときに入口が壊れたまま気づかない事態を防ぐのが主目的です。
* `live` / `archive` の `href` が外部URLでない。`public/` の外も指していない。
* `thumb` の画像が実在する（`community` も必須）。`community` は `thumbAlt` が空でない。
* `community` の `href` が上記の外部URLの規則を満たす。`operator.handle` があり、`operator.profileUrl` が `https://x.com/` + ハンドルと一致する。`community` の `accent` が公式 Primary `#72246c` でない。`community` 以外に `operator`・`thumbAlt` が無い。
* `accent` が `#rrggbb` の形。
* `name`、`description` が空でない。
* 現役のツールが1件以上ある。0件だと入口から導線が消える（`community` だけの入口にしない）。`community` は0件でも落とさない。

`tools/check-static-assets.mjs` に次を追加します。

* `index.html` が `tools.json` と入口用JavaScriptを参照していること。
* `<!-- tools:begin -->` と `<!-- tools:end -->` の間のリンク先が、`tools.json` の全件の `href` と一致すること。ブロック内でツールの `href` 以外に許すのは、`community` の `operator.profileUrl` だけ（データに無い外部リンクを見逃さない）。
* `index.html` が `privacy.html` と `data-site-link="contact-form"` を持つこと。`privacy.html` が `assets/privacy.css`・`assets/topbar.css`・`assets/analytics.js`・`index.html`・`data-site-link="contact-form"` を持つこと（2026-12-05）。
* `public/` のどのページも Google の配信元から読み込まないこと（2026-12-05。「お問い合わせとプライバシーポリシー」）。
* `public/` のどの HTML にも `［未定` が残っていないこと（2026-12-05。いまは `privacy.html` の最終更新日）。
* `assets/quiz-events.js`（クイズの計測）と `assets/career-quiz-share-image.js`（クイズの結果の画像）を読むページが、`career-quiz.html` 以外に無いこと（2026-12-05。`docs/quiz-events.md`、`docs/career-quiz.md`）。
* `career-quiz.html` が `assets/topbar.css`・`assets/career-quiz.css`・`assets/career-quiz-core.js`・`assets/career-quiz-share-image.js`・`assets/career-quiz.js`・`assets/quiz-events.js`・`assets/analytics.js`・`data-site-link="contact-form"`・`privacy.html`・`index.html` を持つこと。`assets/career-quiz.css` の括弧が閉じていること（2026-12-05。`docs/career-quiz.md`）。

`npm run check:seo`（`check:static` から呼ぶ）は、`node tools/build-seo.mjs --check` で
カード、`sitemap.xml`（`lastmod` を含む）、`robots.txt`、各ページの `og:image` / `og:image:alt` / `og:url` / canonical が生成結果と一致するか、`tools/seo-lastmod.json` の指紋がいまのページと一致するか、お問い合わせのリンクの `href` が `tools/site-links.json` と一致し、その URL が受け付ける形か（2026-12-05）を見ます。

## 実装の段取り

見た目を伴う変更のため、`docs/ui-prototype-workflow.md` に従いプロトタイプを先に作ります。

1. ~~**見た目の設計**~~ 済み。紫を基調にし、ポートフォリオ型のグリッドに決めた。
2. ~~**プロトタイプ**~~ 済み。`experiments/site-index/` にあり、GitHub Pagesで確認できる。
3. ~~**`tools.json` と検証**~~ 済み。`public/data/tools.json` と `tools/validate-tools.js`。
4. ~~**本番実装**~~ 済み。`public/index.html` と `assets/index.css` / `index-page.js` / `index-nebula.js` / `index-motion.js`。
5. ~~**メタ情報の統一**~~ 済み。入口ページを含む公開6ページに `description` / favicon / OGP を入れた。
6. 本番反映は `docs/deploy-policy.md` の手順に従う。
7. ~~**検索とSNS向けの土台**~~ 済み（2026-10-14）。カードの事前出力、ページ別OGP、canonical、`sitemap.xml` / `robots.txt`、アクセス解析の入れ物。

## 本番のファイル構成

| ファイル | 役割 |
| --- | --- |
| `public/index.html` | 骨組み。上部バー、見出し、グリッドの器、ABOUT、フッター |
| `public/assets/index.css` | 配色、背景、キャラクター、グリッド |
| `public/assets/index-page.js` | 事前出力されたカードに出現演出を付ける。事前出力が無いときだけ `tools.json` から組み立てる |
| `public/assets/index-nebula.js` | 生WebGLの背景。進行的強化として足す |
| `public/assets/index-motion.js` | 動きを止めるかどうかの設定 |
| `public/assets/thumbs/` | 各ツールのスクリーンショット（`community` の6枚はこちらで外部サイトを撮ったもの） |
| `public/assets/avatar.webp` | 作り手のアイコン |
| `public/assets/analytics.js` | アクセス解析。全公開ページから読む |
| `public/assets/quiz-events.js` | クイズの計測の送信ヘルパー。読んでよいのはクイズのページ `career-quiz.html` だけ（2026-12-05。`docs/quiz-events.md`） |
| `public/assets/career-quiz-share-image.js` | クイズの結果をブラウザの中で画像（PNG）にする部品。どこへも送らない。読んでよいのはクイズのページ `career-quiz.html` だけ（2026-12-05。`docs/career-quiz.md`） |
| `public/assets/ogp/` | ページ別のOGP画像 |
| `public/sitemap.xml` / `public/robots.txt` | 検索エンジン向け。`tools/build-seo.mjs` が生成 |
| `public/privacy.html` / `public/assets/privacy.css` | プライバシーポリシー（2026-12-05） |
| `tools/build-seo.mjs` | カード、sitemap（`lastmod` 付き）、robots、各ページのOGP・canonical、お問い合わせのリンクの `href` をそろえる |
| `tools/site-links.json` | お問い合わせ（Google フォーム）の URL の正本。`tools/build-seo.mjs` が読む。公開しない（URL はリンクとしてページに出る） |
| `tools/seo-lastmod.json` | sitemap の `lastmod` の記録（ページごとの指紋と日付）。`tools/build-seo.mjs` が書く。公開しない |
| `tools/ogp/` | ページ別OGP画像の型と生成スクリプト |

`index-` を頭に付けているのは、`assets/` に日程・スカッドのファイルが同居しているためです。どのページのものかがファイル名で分かるようにしています。

## この設計で決めていないこと

* `TradePost/` に `index.html` が無く `/TradePost/` で到達できない問題（`docs/production-inventory-audit.md` の未解決課題）。入口から `index-v1.html` へ直接リンクすれば導線は成立しますが、URLの見た目としては整えたいところです。
