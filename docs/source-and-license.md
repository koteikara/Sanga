# 出典・ライセンス管理

確認基準日: 2026-08-21（そのあとに足した行は、行の中に確認日を書いています。最新の変更は 2026-12-06 の「フォント」（Career Path SANGA の Shippori Mincho・JetBrains Mono を削除し、DM Serif Display を題に使う））

## 目的

公開データ、画像素材、加工物、第三者製ソフトウェアについて、出典、生成経路、権利確認の状態を区別して記録します。

この文書はリポジトリ内の事実関係を整理する運用記録であり、法的な利用許諾を示すものではありません。不明な素材を「非営利だから利用可能」「出典を書けば利用可能」と判断しません。

## 現在の棚卸し

| 区分 | 対象 | 現在の状態 |
| --- | --- | --- |
| 日程データ | `public/data/matches.json` | 各試合に `source_url` と `source_checked_at` を保持。Jリーグ・京都サンガF.C.等の公開情報を参照。acl-md8 の会場の出典の経緯は下の「acl-md8 の会場」 |
| チケット販売スケジュール | `docs/sheets/ticket-sales.2026-08-28.csv` | 公式のチケット販売スケジュールを2026-08-28に確認したスナップショット。全行に `source_url` と `retrieved_at_jst` を保持。保持するのは日時・対象・試合との対応という事実のみで、記事本文・画像は含まない。`experiments/supporter-timeline/` のプロトタイプが参照し、公開物には未反映 |
| 特典チケットの条件 | `experiments/supporter-timeline/benefit-tickets.json` | SANGA CREWの各コースの特典チケット枚数と有効期間を2026-08-28に確認したもの。`sources` に公式ページのURLを保持。プロトタイプが枚数の初期値と利用条件の表示に使う |
| 祝日データ | `public/assets/calendar.js` の `HOLIDAYS`（35件） | 内閣府「国民の祝日について」令和8年（2026年）・令和9年（2027年）を2026-09-08に確認して書き写したもの。出典 https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html 、機械可読版 https://www8.cao.go.jp/chosei/shukujitsu/syukujitsu.csv 。取り込んだのは祝日法（昭和23年法律第178号）が定める日付そのもので、ページの文章・画像は含まない。内閣府サイトの利用条件ページは確認基準日時点で所在を確認できておらず、利用条件は未確認 |
| クラブカラー | 入口の `--purple-base` ほか（下の「クラブカラー」） | Jリーグ公式ブランドガイド 2026/27 の京都サンガF.C. Primary `#72246C`。2026-11-13に色の数値だけを確認。ロゴとグラデーション画像は置いていない。利用条件は未確認 |
| 選手データ | `public/data/players.json`、`docs/sheets/players.csv` | 公式サイトを参照して手入力。公式ページの具体的URLと確認日が未記録 |
| Career Path SANGA（経歴クイズ）の選手データ | `public/data/career-quiz.json` | Wikidata（CC0）を土台に、公表済みの事実を手で確認したもの。公式の文章・写真は含まない。出典 URL・確認状況は非公開の作業メモにある。入っているのは 315 人の名前・ポジション・国籍（2 文字の国コード）・京都での在籍の最初と最後の年度・在籍した学校やクラブの名前と順番だけで、文章は無い（2026-12-05 追加。2026-12-06 に OB 18 人と国籍を足した。データの基準日は 2026-12-06）。国籍は Wikidata の「国籍」（P27）を基本に、無い選手は日本語版ウィキペディアで確かめた。2 人は国籍そのものの出典が見つかっておらず、Kou が確認して日本とした（`docs/career-quiz.md` の「データの作り方」）。一部の経歴は日本語版ウィキペディアか Wikidata にだけ出ていて、ほかの出典で確かめきれていない。その経歴にはデータの中で印を付けている（`wikiOnly`、`proWikiOnly`）。予想スカッドの `players.json` とは別のデータで、突き合わせていない。形と検査は `docs/career-quiz.md` |
| 対戦相手ロゴ | `public/assets/logos/` 10件 | `docs/sources/` の画像を複製して配置。元ページURLと利用許諾が未確認 |
| 背番号タイル | `public/assets/players/` 39件 | `docs/sources/players-numbers.jpeg` から切り出した加工物。元ページURLと利用許諾が未確認 |
| スカッド見出し | `public/assets/squad/` 7件 | リポジトリ内のHTML/CSSから生成。生成元は `experiments/squad-builder/assets/*-source.html`。8番目の「シンプル」は画像を使わず文字で表示 |
| スタジアムの座席配置 | `experiments/stadium-3d/layout.json` | サンガスタジアム by KYOCERA「座席案内」の座席図PDF（https://sangastadium-by-kyocera.jp/seat-guide ）と、京都府「京都スタジアム（仮称）インフォメーションパッケージ」平成30年1月 p.15・p.18（https://www.pref.kyoto.jp/sposei/news/documents/11ms.pdf ）を2026-10-07に確認し、`experiments/stadium-3d/extract/build_layout.py` で計算した座標。保持するのは席の位置・列・番号（2026-10-09 から座席図に印刷された番号を読み取ったもの）・ブロック名と資料の寸法という事実で、PDF・図面・画像・文章は含まない。サンガスタジアム by KYOCERA のサイトは、2026-10-07時点でサイトマップに利用規約のページが無く、プライバシーポリシー（https://sangastadium-by-kyocera.jp/privacy-policy ）にも著作物の扱いの記載がないため、利用条件は未確認。検証用プロトタイプでのみ使い、公開物には未反映 |
| スタジアムの位置と向き | `experiments/stadium-3d/sun.js` の `STADIUM` | OpenStreetMap のピッチの形（https://www.openstreetmap.org/way/733921520 、2026-10-09確認）から測った中心の緯度経度と長辺の向きの3つの数値。© OpenStreetMap contributors、ODbL。地図データそのものは含まない。座席ビューの日差しの計算にだけ使う |
| 訪日客向けチケット案内へのリンク | `public/home-en.html`、`public/home-ko.html` の `.home-ticket` | ページ本文・画像は複製していない。公式ページへのリンクだけ（2026-11-16）。下の「訪日客向けチケット案内のリンク」 |
| ホーム観戦ガイドの案内 | `public/data/home-guide.json` | 手で書いた行き方・散策・宿の紹介文。散策先とスタジアム・駅の座標は OpenStreetMap（Nominatim の検索結果、© OpenStreetMap contributors、ODbL）の数値を2026-10-16に確認したもの。宿の紹介は楽天トラベルの宿の案内（https://travel.rakuten.co.jp/HOTEL/187555/ 、https://travel.rakuten.co.jp/HOTEL/181808/ ）を確認して自分の言葉で書いたもの。散策先の説明は保津川下り・嵯峨野観光鉄道・亀岡市観光協会・亀岡市・京都府の公開情報を確認して書いた要約で、文章・画像は複製していない。駐車場は各予約サービスの検索結果ページへのリンクだけで、駐車場の一覧や料金は複製していない。試合の日の駐車場（SANGA CREW 会員の駐車場、保津川下りの駐車場、イオン亀岡店）は、Jリーグチケット・保津川下りの案内・ワクタカスポーツのまとめ記事（https://wakutakasports.com/kyoto-soccer-parking/ 、2026-09-19更新。ページからはリンクしない）を確認して自分の言葉で書いた。 |
| ホーム観戦ガイドの写真（かめコレ） | `public/assets/home/stadium.webp`、`hozugawa.webp`、`torokko.webp`、`izumo-daijingu.webp` | 亀岡市「かめコレ-かめおか画像オープンデータコレクション-」（https://www.city.kameoka.kyoto.jp/site/kamecolle/ ）の写真4点（青空とスタジアム、秋の保津川下り、トロッコ列車、出雲大神宮。いずれも提供者 亀岡市）。CC BY 4.0（市の「オープンデータを利用する場合の条件」https://www.city.kameoka.kyoto.jp/soshiki/9/2066.html ）。960×540に切り抜いて WebP に縮め、リポジトリに置いた。写真の下に「写真：亀岡市 / CC BY 4.0（かめコレ（亀岡市））」を出す。2026-10-16確認 |
| ホーム観戦ガイドの写真（Wikimedia Commons） | `public/data/home-guide.json` の `spots[].photo`、`specialties[].photo` | Wikimedia Commons の写真6点を、Wikimedia のサーバーの960px縮小画像で読み込む（リポジトリには置かない）。写真の下に作者・利用条件・Commons のファイルページを出す。CC0: 鍬山神社（Saigen Jiro）、穴太寺（Kuroshiononeko）。CC BY 4.0: 湯の花温泉（ブルーノ・プラス）。CC BY-SA 4.0: 亀岡市文化資料館（さかおり）、丹山酒造（Asturio Cantabrio、名物の欄）。CC BY-SA 3.0: 丹波亀山城跡（kamoseiro）。スタジアム・保津川下り・トロッコ・出雲大神宮は2026-10-16に かめコレ の写真へ差し替えた。名物の紹介文は亀岡市・京都府の公開情報を確認して自分の言葉で書いた。2026-10-16確認 |
| ホーム観戦ガイドの宿の写真 | `featured_hotels[].image_urls` | 楽天トラベルの画像（img.travel.rakuten.co.jp）を直接読む。複製しない出典は同ファイルの `meta.sources` |
| 画像生成ライブラリ | `modern-screenshot` 4.6.5、`html-to-image` 1.11.11 | いずれもMIT License。前者はライセンス全文と取得記録を同梱、後者は検証ページからCDN読込 |
| フォント | `public/assets/dm-serif-display-latin.woff2` | 本文は端末のシステムフォント。同梱は DM Serif Display（latin、SIL Open Font License 1.1）の 1 書体だけで、SUPPORTER TIMELINE と Career Path SANGA の題が読む。2026-12-05 にクイズ用に足した Shippori Mincho・JetBrains Mono は、2026-12-06 にファイルとライセンス文書ごと削除した。ライセンス全文は `public/assets/dm-serif-display-OFL.txt`。版・取得元は `THIRD_PARTY_NOTICES.md` の「フォント」。Google Fonts などの配信からは読まない |
| プロジェクト独自部分 | リポジトリ全体 | ルート `LICENSE` なし。第三者への包括的な利用許諾は未設定 |

## acl-md8 の会場（2026-11-24）

ACL 2026/27 リーグステージ第8節（match id `acl-md8`、ポートFC、2027-02-16 19:00）の会場は、パトゥムターニー・スタジアム（True BGスタジアム）。2026-11-11 に X投稿を出典にして更新し、2026-11-24 に京都サンガ公式のACL特設サイトが新しい会場に直ったのを確認して、出典を特設サイトに戻した。

| 項目 | 内容 |
| --- | --- |
| 保持したもの | 会場名の文字列と、出典URL、確認日 `2026-11-24`。ページの本文は写していない |
| 出典URL | https://www.sanga-fc.jp/acle26-27 （京都サンガ公式のACL 2026/27 特設サイト） |
| 2026-11-24 の表示 | MD8 は「2.16 TUE 19:00（※日本時間）」、会場「パトゥム・ターニー・スタジアム（タイ）」、対戦相手ポートFC、アウェイ |
| 会場名の表記 | `matches.json` の会場名「パトゥムターニー・スタジアム（True BGスタジアム）」は変えていない。特設サイトとは中黒の位置と括弧内が違う。表記をそろえるかは別の判断 |
| 以前の出典 | https://x.com/ThaiFootballs/status/2120056622617969015 （2026-11-11 確認。ポートFCの発表を伝えた投稿。公式が直るまでのつなぎ）。https://www.sanga-fc.jp/news/detail/21321 （2026-11-11 時点で会場はタマサートスタジアムのまま） |
| 探して見つからなかったもの（2026-11-11） | ポートFC公式サイト（https://portfcofficial.com/）と公式SNS、AFC公式で、この試合の会場変更が分かるページ。AFCの日程表PDF（https://assets.the-afc.com/2026-27_ACL_Elite/Downloads/Match_Schedule/ACL-Elite-26-27-LS-%E2%80%93-Draw-Results-&-Match-Schedule.pdf ）は 2026-08-18 時点で、2月16日の会場が Thammasat Stadium のまま |
| 使わなかったもの | 鹿島アントラーズ公式の会場変更告知（https://www.antlers.co.jp/en-world/blogs/news/2611119tnpx7 、2026-11-11）。対象は12月2日の鹿島戦だけで、京都の試合は書いていない。報道サイトの記事も出典にしていない |
| 住所・座標 | 未確認。作っていない。`stadiums.json` の座標は日本国内に限る検証があり、タイの会場は入れられない |

## 公式由来画像の対応関係

同一Git blobであることを基準に、元素材と公開側の配置を照合しました。

| 元素材 | 公開側 |
| --- | --- |
| `docs/sources/202405052125_3.png` | `public/assets/logos/fc-maruyasu.png` |
| `docs/sources/logo_myfc.png` | `public/assets/logos/fujieda-myfc.png` |
| `docs/sources/MD1.webp` | `public/assets/logos/ota-hanasichien.webp` |
| `docs/sources/MD2.webp` | `public/assets/logos/rajaburi.webp` |
| `docs/sources/MD3.webp` | `public/assets/logos/newcastle-jets.webp` |
| `docs/sources/MD4.webp` | `public/assets/logos/hoang-anh-hanoi.webp` |
| `docs/sources/MD5.webp` | `public/assets/logos/pohang-steelers.webp` |
| `docs/sources/MD6.webp` | `public/assets/logos/buriram-united.webp` |
| `docs/sources/MD7.webp` | `public/assets/logos/jeonbuk-hyundai.webp` |
| `docs/sources/MD8.webp` | `public/assets/logos/port-fc.webp` |
| `docs/sources/players-numbers.jpeg` | `public/assets/players/*.webp` 39件 |

`docs/sources/779180131_18617683789036083_7571439592477953627_n.jpg` は、確認基準日時点で `public/` に同一blobの配置を確認できませんでした。元ページと保存目的は未記録です。

## 公式サイトの権利表示

確認したページ:

- 京都サンガF.C. 利用規約: https://www.sanga-fc.jp/other/rules
- Jリーグ 著作権について: https://www.jleague.jp/general/copyright/
- Jリーグ プロパティ利用規約: https://aboutj.jleague.jp/corporate/activities/various_rights/property/

確認基準日時点で、京都サンガF.C.の利用規約は、許諾がある場合を除き、サイト上の文書・画像・ロゴ・エンブレム等の複製や転用を認める内容ではありません。Jリーグもクラブの商標権・著作権・肖像権等は各クラブに帰属すると案内しています。

したがって、現在のロゴと背番号加工物は「出典を記載すれば継続利用できる」とは扱いません。許諾の確認、独自表現への差し替え、または削除の判断が必要です。

## 運用ルール

画像、文章、データ、ライブラリ、フォントを追加・更新するPRでは、次を記録します。

1. 元ページの名称とURL
2. 権利者または配布者
3. 取得日・確認日
4. 元ファイルと利用先
5. 加工内容
6. ライセンスまたは利用条件
7. 許諾の有無と確認方法
8. 再配布できる根拠
9. 未確認事項と公開可否

追加時の判断:

- 出典URLだけでは利用許諾の根拠にしない。
- 非営利・非公式であることだけでは複製可能と判断しない。
- GitHubの公開リポジトリ内は、`public/` 以外も第三者が閲覧・取得できる前提で扱う。
- 権利状態が不明な画像は新規追加せず、独自作成の文字・図形・データ表現を優先する。
- 第三者ライブラリはバージョン、上流URL、ライセンス全文、変更の有無を記録する。
- 判断できない場合はコミットせず、権利者への確認または素材の差し替えを選ぶ。

## 未確認事項と次の判断

### 現行公開の暫定判断

2026-08-21時点では、`public/assets/logos/` の対戦相手ロゴ10件と `public/assets/players/` の背番号タイル39件について、利用許諾が未確認であることを認識した上で、差し替え方針が決まるまで既存公開を継続します。これは利用許諾を確認済みとする判断ではありません。

新規の公式由来画像は追加せず、許諾確認、独自表現への差し替え、または削除を別PRで判断します。本番デプロイ時は、この暫定判断が変更されていないことをPRまたはデプロイ実行記録で確認します。

| 優先度 | 対象 | 必要な判断・作業 |
| --- | --- | --- |
| 高 | 公開中の対戦相手ロゴ10件 | 利用許諾を確認する。確認できない場合は文字表記等への差し替えを検討する |
| 高 | 公開中の背番号タイル39件 | 元画像の利用許諾を確認する。確認できない場合は独自生成の背番号表現へ差し替える |
| 中 | `docs/sources/` の画像11件 | 元URL、権利者、保存目的を特定する。不要・未確認素材の削除は別PRで判断する |
| 中 | 選手データ | 参照した公式選手一覧のURLと確認日を次回更新時に記録する |
| 低 | リポジトリ全体のライセンス | オープンソース化するか、権利留保のままにするか所有者が決定する |

## TLSの中間証明書（2026-10-15 追加）

| 項目 | 内容 |
| --- | --- |
| 対象 | `tools/certs/cybertrust-japan-sureserver-ca-g4.pem` |
| 名称 | Cybertrust Japan SureServer CA G4 |
| 配布者 | サイバートラスト株式会社 |
| 取得元 | http://crl.cybertrust.ne.jp/SureServer/ovcag4/ovcag4.crt （葉の AIA。DER を PEM に変換） |
| 公開値の確認 | https://www.cybertrust.ne.jp/ssl/download-ca/sureserver-ov.html を 2026-10-15 に確認。SHA-256 `83:46:92:2C:B8:73:0B:B6:AE:71:AB:03:BF:C4:24:62:F4:16:04:23:D9:07:9B:E6:43:85:62:1A:C5:87:76:72` |
| 発行者 | Security Communication RootCA2（SECOM Trust Systems） |
| 有効期限 | 2029-05-29 |
| 使い方 | `ticket-sales-sync.yml` の `NODE_EXTRA_CA_CERTS`。秘密鍵は含まない |
| 加工 | DER から PEM への変換のみ |
| 許諾 | 認証局が配布する中間証明書。リポジトリに置いて TLS の検証に使う |

`www.sanga-fc.jp` の葉は、この中間証明書がないと Node が検証できません。検証を無効にはしていません。

## 訪日客向けチケット案内のリンク（2026-11-16）

英語版・韓国語版ホーム観戦ガイドの冒頭に、公式ページへのリンクを足しました。文章・画像・価格表は写していません。アフィリエイトリンクではありません。

| 項目 | 内容 |
| --- | --- |
| 置き場所 | `public/home-en.html`、`public/home-ko.html` の `.home-ticket`（PR 表記の直下）。日本語版 `home.html` には置いていない |
| 残しているリンク | 京都サンガF.C. 英語チケット案内 https://www.sanga-fc.jp/ticket/english_ticket_page （2026-11-16 に 200。題は「BUY TICKET \| Enjoy Football at SANGA STADIUM by KYOCERA \| KYOTO SANGA F.C.」。末尾スラッシュなし） |
| 追加1 | チケットぴあ 英語購入ページ（京都サンガ） https://quick.pia.jp/kyotosanga_en/ 。2026-11-16 に 200、転送なし。題は「KYOTO SANGA F.C. Official Ticket Site \| Buy Matchday Tickets」。運営はぴあ |
| 追加2 | J.LEAGUE 公式の訪日客向けチケット案内 https://www.jleague.jp/en/special/clubtickets-lp/ 。2026-11-16 に 200、転送なし。題は「Buy tickets to watch football in Japan! \| J.LEAGUE」。運営は公益社団法人日本プロサッカーリーグ |
| 付けていないもの | utm、fbclid などのトラッキング用クエリ。ページ本文の複製 |
| 利用条件 | 各公式サイトのページをリンクしているだけで、本文の転載許諾は取っていない。リンクすること自体の許諾確認は未了 |
| 韓国語 | 追加2件の表示文言は 2026-11-16 ネイティブ確認済み。ぴあは「티켓피아에서 예매 (영어)」、補足は「교토 산가 티켓을 영어로 예매할 수 있는 페이지입니다。」。J.LEAGUE のタイトルは「일본 방문객을 위한 J리그 티켓 안내 (영어)」（変更なし）、補足は「일본을 방문해 경기를 직관하려는 분들을 위한 J리그 공식 안내입니다。」 |

## クラブカラー（2026-11-13）

公開ページで共有するサンガ色を、Jリーグ公式ブランドガイドのクラブカラーに合わせました。

| 項目 | 内容 |
| --- | --- |
| ページ | クラブカラーグラデーション（見出しは 2026/27 Season） https://brand.jleague.jp/ja/visual-identity/color/club-colors-gradient/ |
| 確認日 | 2026-11-13。京都サンガＦ.Ｃ. は Primary `#72246C` のみ。Secondary の表示は無い。グラデーションは `#72246C` から `#450041` |
| 画面に置いた値 | Primary `#72246C`（RGB 114, 36, 108）。入口 `index.css` の `--purple-base`、年間スケジュール `style.css` の `--purple` と、その色の `rgba(114,36,108,…)`、タイムライン `timeline.css` の `--anchor`、観戦ガイド `away.css` の `--accent` / `--j1`（ホームはこれを継承。読み込み前の面は `home.css` の `rgba(114,36,108,.04)`）、過密日程の J1（`calendar.css` の `--j1` と `calendar.js`）、`tools.json` の年間スケジュール・ホーム観戦ガイド・アウェイ遠征ガイドの `accent`、各ページ favicon の紫 |
| 置いていないもの | グラデーション暗側 `#450041`。入口の `--purple-deep` / `--purple-lit`、ネビュラの色、予想スカッドの背番号タイル地色 `#750069`、ツールごとの別アクセント。ガイドの画像・ロゴも複製していない |
| 白文字との比 | `#72246C` と `#FFFFFF` で約 9.6:1 |
| 利用条件 | 未確認。非公式のファンサイトが、公開されている色の数値を自分のUIに使うことの許諾としては扱っていない |

## 第三者製ソフトウェア

全HTML/CSS/JavaScriptを検索し、外部ライブラリ参照として `modern-screenshot@4.6.5` と `html-to-image@1.11.11` を確認しました。その後、検証用プロトタイプ `experiments/stadium-3d/` で `three@0.170.0`（CDN読込）と、座席データを作る開発用ツールとして PyMuPDF（同梱しない）を使い始めました。一覧とライセンス表示の所在は `THIRD_PARTY_NOTICES.md` を正とします。
