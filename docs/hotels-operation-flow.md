# Hotels Operation Flow

`Sanga` 本体でホテル JSON を配布するまでの運用メモです。

## 現在の運用（2026-12-11確認）

- 楽天トラベルAPI（VacantHotelSearch）から、これから行われる国内アウェイ戦（ACLは除く）とサンガスタジアムのホーム戦の、前泊・当日泊のホテル候補を取る（`tools/hotels/build_match_hotels.py --all-away --all-home`）。`matches.json` で `is_visible: false`（非表示）にした試合は取らない（2026-12-10 から。「アウェイ遠征ガイド」の「更新」）。
- 宿泊日（前泊＝試合日の前日、当日泊＝試合日）がいまの `matches.json` と合わない試合の宿は、ガイドに出さず「準備中」にする（2026-12-11 から。試合日が動いた・未定になった試合。「アウェイ遠征ガイド」の「更新」の「宿泊日が日程と合わない宿は出さない」）。
- `.github/workflows/hotels-sync.yml` が毎週月曜に取り直す（cron は 10:00 JST。2026-11〜12月の実際の開始は16〜18時台だった）。差分があれば下書きPRを作り、確認してからマージする。デプロイはしない（本番反映は手動デプロイ）。
- 表示先はアウェイ遠征ガイド（`public/away.html`）とホーム観戦ガイド（`public/home.html`、英語版・韓国語版）。日程ページには出さない。
- `public/data/hotel-index.json` には33試合分が入っている（`meta.updated_at` 2026-11-30 18:23）。試合ごとのファイルは `public/data/hotels/{match_id}.json`。
- ホテルのリンクは、楽天がアフィリエイトIDつきで返した `hotelInformationUrl` をそのまま使う（「アウェイ遠征ガイド」）。
- チェックイン日が今日（Asia/Tokyo の暦日）以前の泊は取り直さず、前回のリストを残す（「アウェイ遠征ガイド」の「更新」）。
- このサイトでは、ホテルのリンクのクリック数など利用状況を計測していない（`away-guide.js` / `home-guide.js` にクリックの計測は無い。ページの閲覧数だけ、サイト全体のアクセス解析で数える。`docs/site-index.md`「アクセス解析」）。

手順の正は「アウェイ遠征ガイド」「ホーム観戦ガイド」の節です。「PR #122 時点の到達点」は経緯として残しており、現在の挙動ではありません。

## 基本方針

- API 調査は `jleague_hotel_` で継続する
- 本番掲載向けの整形と配置は `Sanga/tools/hotels` に寄せる
- フロントエンドは `public/data/` の静的 JSON を読む

## PR #122 時点の到達点（履歴。現在の挙動ではない）

- `public/data/hotel-index.json` を空索引として追加した。
- PR #122 時点では公開ページにホテルデータ件数と更新情報を表示する小さなプレビュー枠を追加していたが、2026-07-09 の見直しで、スケジュールと直接関係しない情報を表示しない方針に戻した。
- `tools/hotels/` に、楽天 API 調査用 CLI、公開 JSON 生成 CLI、内部モデル、公開スキーマ変換の足場を追加した。
- 実データ取得・ホテル詳細表示・宿泊条件の本決定は未実装である。

## 生成ステップ

1. 試合情報から対象 `match_id` と宿泊条件を決める
2. Rakuten API から候補を取得する
3. 内部モデルでタグ付けや除外ロジックを適用する
4. `public/data/hotels/{match_id}.json` を出力する
5. `public/data/hotel-index.json` を更新する

`build_match_hotels.py` は楽天 API から実データを取る（ダミー候補を出していたのは PR #122 時点の足場で、今は無い）。宿泊日（前泊と当日泊）、スタジアムと駅の座標、料金の出し方、アフィリエイトリンクの表記は「アウェイ遠征ガイド」の節を正とする。

## 手動確認コマンド

取り直しの手順は「アウェイ遠征ガイド」の「更新」を正とする。API を呼ばずに確かめるだけなら次のとおり（どれも `npm run check:data` / `npm run check:away` から呼ばれる）。

```bash
node tools/validate-hotels.js
python3 -m py_compile tools/hotels/build_match_hotels.py tools/hotels/rakuten_client.py tools/hotels/check_keep_past_nights.py
python3 tools/hotels/check_keep_past_nights.py
```

`build_match_hotels.py` は `public/data/hotel-index.json` と `public/data/hotels/{match_id}.json` を書き換えるため、手で実行したら差分を確かめる。

`node tools/validate-hotels.js` は、索引の各試合について `matches.json` の `id` との対応、`data/hotels/{match_id}.json` の存在、件数、日付、ホテル候補の基本フィールドを確認する。


## 今後の実装ポイント

PR #122 時点で挙げた4点のうち、スタジアム座標と検索半径（`stadiums.json`、スタジアムから3km・駅から1km）、更新日時と生成元のメタデータ（`meta.updated_at` / `meta.source`）、フロントエンドの読み込み導線（アウェイ遠征ガイド・ホーム観戦ガイド）は実装済み。残るのは次の1点。

- 人数パターン別の価格比較（今は2名・1泊だけ）

## アウェイ遠征ガイド（2026-10 実装）

ホテル候補は、日程ページではなく独立ページ `public/away.html`（`assets/away-guide.js`）で表示する。2026-07-09 の「スケジュールと直接関係しない情報を日程ページに出さない」方針に従い、`timeline.html` と `sanga202627season.html` にはホテル・交通の表示もリンクも足していない（入口の `tools.json` のカードからだけ辿れる）。

### データの流れ

| 入力 | 出力 |
| --- | --- |
| `public/data/stadiums.json`（スタジアムと最寄り駅の座標。matches.json の `venue` 略称で引く） | ホテル検索の中心点 |
| 楽天トラベル VacantHotelSearch | `public/data/hotels/{match_id}.json` と `hotel-index.json` |
| `docs/sheets/away-transport.csv`（最寄り駅・アクセス・任意の交通リンク） | `public/data/away-guide.json`（`tools/generate-away-guide.js`） |

- 対象は国内のアウェイ戦（ACL は除く）。宿泊は前泊（試合前日チェックイン）と当日泊（試合の日チェックイン）の2通りで、どちらも2名・1泊。1泊ごとにスタジアムから半径3kmと最寄り駅から半径1kmの2回検索し、それぞれ安い順に6件まで、重なりを除いて最大12件を安い順に並べる（1試合4回のAPI呼び出し、1秒1回）。日程未定の試合は候補日の早いほう。試合日も候補日も無い試合は取らない（`match_day()` が空になり、`--all-away` / `--all-home` の対象から外れる）。
- 最寄り駅は `stadiums.json` の `station_name` / `station_latitude` / `station_longitude`。座標は「国土数値情報（鉄道データ）」（国土交通省、CC-BY-4.0）を OpenPOI API（https://openpoiapi.com/）で駅名とスタジアム周辺15kmで検索し、いちばん近い同名の駅を採った（2026-10-16確認。出典は `stadiums.json` の `meta.station_source`）。`tools/validate-stadiums.js` が名前の形と、スタジアムから15km以内であることを確かめる。
- 最寄り駅の周りに宿がほとんど無いスタジアムには「宿泊の拠点駅」`hub_name` / `hub_latitude` / `hub_longitude` / `hub_note`（行き方）を置き、駅周辺の検索をそこで行う（2026-10-16）。選び方は、スタジアムへ乗り換えなしか少ない乗り換えで行けて、OpenPOI API で「ホテル」を半径1kmで検索した件数が多い駅。現在: パナスタ→新大阪、メルスタ→東京（高速バス。スタジアム周辺にも駅周辺にも宿が少ないため、遠征の宿泊地として多い東京駅を採る）、埼スタ→浦和、水戸信ス→水戸、フクアリ→千葉、味スタ→調布、ノエスタ→神戸、ハナサカ→天王寺。ページでは「泊まるなら ○○駅周辺」と出す。
- スタジアムの欄には、OpenStreetMap の埋め込み地図（`export/embed.html`、キー不要、`loading="lazy"`）と、Googleマップで周辺の「グルメ／ラーメン／居酒屋／カフェ」を検索するボタン（スタジアム周辺と、拠点駅か最寄り駅の周辺）、市の「ご当地グルメ」をGoogle検索するリンクを置く。
- 料金は、VacantHotelSearch が返す空室プラン（`roomInfo` の `roomBasicInfo` と直後の `dailyCharge`）のうち、`dailyCharge.total`（その日1泊の合計料金）が最安のもの（`stay_charge_total`）。並び順もこの料金。ページでは「2名1泊 ¥○〜」と、2で割った「1人 約¥○」、食事の有無を出す。プランが取れなかった宿だけ `hotelMinCharge`（楽天の説明では「1部屋1泊あたり、税・サービス料込みの最安値の目安」）を「目安」として出す。楽天の説明には `total` が指定人数分かどうかが書かれていないため、実際の応答で `rakutenCharge`・`chargeFlag`（0=1人あたり、1=1室あたり）と突き合わせて確かめる。
- **チェックイン日が今日以前の泊は取り直さない（2026-11-24）。** VacantHotelSearch は取得時点で空いている部屋しか返さないので、チェックイン日の当日以降に取り直すと候補が急に減る（2026-11-23 17:32 の週次取得で、翌日の浦項戦 acl-md5 の前泊が8件から4件になった。#410）。`build_match_hotels.py` は前泊・当日泊を別々に見て、チェックイン日が今日（Asia/Tokyo の暦日。時刻は見ない）以前の泊は API を呼ばず、実行を始めたときの `public/data/hotels/{match_id}.json`（ワークフローでは checkout した main の公開JSON）の配列を、順番も中身も変えずに残す。取り直すのは今日より先の泊だけ。詳しくは下の「更新」。
- 取得条件・日時（`meta.updated_at`、JST）をページに表示する。`meta.updated_at` は「この試合のファイルを最後に書いた時刻」で、泊ごとの取得時刻ではない。広告表記（PR）はページ冒頭と各ホテル欄に出す。
- 見た目は過密日程カレンダーと同じ紫の地・ぼかし（ネビュラ）と紙のカード（`public/assets/away.css`）。試合ごとに大会色の帯（J1 / ルヴァン）、ホテルは写真つきカードを前泊・当日泊の2列で横に流す（2026-10-15、2列化は10-16）。列ごとに件数と「スワイプで他の宿 →」を出し、マウス操作の画面では左右の送りボタンも出す。ホテル名は全角英数字を半角にそろえ（NFKC）、3行まで出す。試合ごとの欄は開け閉めできる（`details` / `summary`。直近の試合と、URL の `#試合ID` の試合だけ最初から開く。ホテルと地図は開いたときに読む。見出しを押したときは中身を620msで伸び縮みさせ（grid の行を 0fr⇔1fr、easeInOutCubic、高さと透明度。時間は `away.css` の `--acc-dur`。JS の保険の時間 900ms はこれより長く保つ）、動きを止める設定〈`prefers-reduced-motion` / 入口ページの切り替え〉ではすぐ切り替える）。試合へ飛ぶ帯は濃い色で、スクロールしても画面の上に貼り付き、いま見ている試合を濃く示す。拠点駅の周りの宿でスタジアムから5kmより遠いものは、スタジアムまでの距離を出さず駅までの距離だけを出す（2026-10-16）。
- ホテルの写真は楽天が返す `hotelImageUrl`（無ければ `hotelThumbnailUrl`）を `img.travel.rakuten.co.jp` から直接読む。画像を複製して置かない。読めないときは写真なしの絵に替える。評価（★と件数）も楽天の値をそのまま出す。楽天ウェブサービスのクレジット（Supported by Rakuten Developers）をページ下に置く。
- A8.net の計測ピクセルは、同じ提携リンクにつきページで1回だけ置く（試合の数だけ表示回数が増えないように）。
- ページを開いた直後の高さ: `affiliates.json` と `away-guide.json` は `Promise.all` で同時に取る。`?v=` 付きは通常のキャッシュ、`data/hotels/*.json`（版数なし）は `cache: "no-store"`。`#awayList` と試合へ飛ぶ帯は、描画後に近い `min-height` を `.is-loading` のあいだだけ持つ（2026-10-27に390px幅で一覧2485px・帯61px、640px以上で一覧2612px）。帯は試合が2件以上のときだけ残し、1件以下ではこれまでどおり隠す。開いた試合のホテルが出てから一覧の予約を外す。リンクの文言と計測ピクセルの出し方は変えていない。
- ホテルのリンクは、楽天がアフィリエイトIDつきで返した `hotelInformationUrl` だけを使う。IDをリポジトリに書かない。

### 認証情報

環境変数（または GitHub Secrets）`RAKUTEN_APP_ID` / `RAKUTEN_AFFILIATE_ID` / `RAKUTEN_ACCESS_KEY`。`openapi.rakuten.co.jp` のAPIは accessKey が必須で、許可サイトの判定に **Origin ヘッダー**が要る（Referer だけだと403 `REQUEST_CONTEXT_BODY_HTTP_REFERRER_MISSING`）。既定は `https://sangasanga.stars.ne.jp`、別ドメインなら環境変数 `RAKUTEN_ORIGIN` で変える。リンクにはアフィリエイトIDが含まれる（楽天が返すURLそのまま。アフィリエイトの性質上、公開されるのは避けられない）。`tools/validate-stadiums.js` は公開JSONに認証情報らしい文字列が混ざっていないかも見る。

### 更新

- 自動: `hotels-sync.yml`（毎週月曜 10:00 JST の cron。実際の開始は夕方になることが多い。`.github/workflows/`）。対象は試合日が今日より先の試合（`upcoming_domestic_away()` / `upcoming_home()`）で、`is_visible: false` の試合は取らない（下の「非表示の試合」）。差分があれば下書きPR（`away-guide.json` が変わると `away-guide.js` / `away.html` の版数も変わるため、コミットは `public/` 全体）。デプロイはしない。`github.token` で作ったPRではCIが自動で動かないので、PR画面から閉じて開き直すか、手元で `npm run check` を確かめてからmergeする。
- 手動: `python tools/hotels/build_match_hotels.py --all-away --all-home`（ワークフローと同じ。アウェイ戦だけなら `--all-away`）→ `node tools/generate-away-guide.js` → `npm run fix:asset-versions` → `npm run check:static`
- API を呼ばない検証: `--response-file tools/fixtures/hotels/vacant-hotel-search.sample.json`（出力は公開データに含めない）
- **泊ごとの取り直し（2026-11-24 から）。** 基準日 `today` は `--today YYYY-MM-DD`、無ければ実行時の Asia/Tokyo の日付。対象試合の選び方と、泊ごとの判定の両方に使う。
  - チェックイン日 > `today`: これまでどおり取り直す。
  - チェックイン日 <= `today`（チェックイン当日の夕方の実行も含む）: API を呼ばず、前回の公開JSONのその泊（前泊は `hotels` / `hotel_count`、当日泊は `same_day_hotels` / `same_day_hotel_count`）をそのまま残す。前泊を残したときは `hotel-index.json` の `hotel_count` も前回の件数のまま。0件の前回も「データあり」として0件のまま残す。
  - 前回が使えないとき（ファイルが無い、その泊の配列が無い、前回の `meta.checkin_date` / `meta.same_day_checkin_date` が今回の日付と違う）は、その泊を0件・空配列にする。宿名・料金・件数を補ったり作ったりしない。
  - 2泊とも残すときは、試合のファイルを書き直さない（`meta.updated_at` も前回のまま）。片方でも取り直したら `meta.updated_at` は今回の時刻。`hotel-index.json` の `meta.updated_at` は、どれか1試合でも取り直したときだけ進める。
  - 残した泊は標準出力に「取り直していない（前回のリストN件を残した）」と出る。
  - 確認: `tools/hotels/check_keep_past_nights.py`（`npm run check:away` から呼ぶ。実APIなし、一時ディレクトリに書く）。今日・過去・未来の泊、前回なし、日付のずれ、前回0件を、ホームとアウェイの両方で見る。
  - 試合日を過ぎた試合は週次の対象から外れるので、問題になるのは試合前日（前泊のチェックイン当日）の実行と、`--match-id` で過ぎた試合を指定したとき。
- **非表示の試合は取らない（2026-12-10 から）。** 敗退で消えた勝ち上がり枠などは、行を消さずに `matches.json` の `is_visible` を `false` にする（購読フィードの墓標の期限に使うため。`docs/operation-flow.md`）。`--all-away` / `--all-home` はその試合を選ばない（`is_hidden()`。`is_visible` が `false` のときだけ非表示で、キーが無い試合は表示扱い）。以前は `upcoming_home()` だけが除いていて、`upcoming_domestic_away()` は見ていなかった。`home_away: "A"` の付いた枠を非表示にすると、週次の取得が楽天APIを叩き、公開JSONと索引に載せるところだった（#474 の監査で発見。2026-12-10 時点の非表示7試合は `home_away` が空なので当たっていなかった）。
  - `--match-id` で明示した試合は、非表示でも今までどおり取る。標準エラーに `注意: {id} は is_visible: false（非表示）です` と出す（止めない）。
  - 非表示にする前に取った `public/data/hotels/{match_id}.json` と `hotel-index.json` の項目は、自動では消さない（この変更の範囲外）。アウェイ遠征ガイドの生成（`tools/generate-away-guide.js`）とホーム観戦ガイド（`public/assets/home-guide.js`）が `is_visible` で除くので、画面には出ない。2026-12-10 時点で、非表示の7試合（sec42〜44、46〜49）は `hotels/` にも索引にも無い。
  - 確認: `tools/hotels/check_skip_hidden.py`（`npm run check:away` から呼ぶ。実APIなし）。作り物の試合で `upcoming_domestic_away()` / `upcoming_home()` と `main(["--all-away", "--all-home"])` に非表示の試合が渡らないこと、`--match-id` の注意、本物の `matches.json` で非表示の試合が選ばれないことを見る。

- **宿泊日が日程と合わない宿は出さない（2026-12-11 から）。** 日程の取り込みは毎晩、ホテルの取得は週1回なので、そのあいだに試合日が動くと、古い日付の宿が「前泊」「当日泊」として出ていた（#482 で後半戦の日程が公式発表に合わせて変わり、sec23・sec24・sec25・sec28 の宿泊日がずれ、sec32・sec33 は試合日も候補日も無い「未定」になった）。
  - 判定は `public/assets/hotel-nights.js`（`SangaHotelNights.isCurrent`）。試合日は確定日、無ければ候補日の早いほう（`build_match_hotels.py` の `match_day()` と同じ）。前泊のチェックイン日（`checkin_date`）が試合日の前日で、当日泊（`same_day_checkin_date`）が書いてあれば試合日と同じときだけ「合っている」。試合日も候補日も無い試合は、どの宿も合っていない扱い。
  - アウェイ遠征ガイド: `tools/generate-away-guide.js` が、索引の `checkin_date` と `hotels/{match_id}.json` の `meta` の両方が合う試合だけ `away-guide.json` に `hotels_path` を書く。合わない試合は空にし、ページは「ホテル候補は準備中です」と出す。
  - ホーム観戦ガイド（英語版・韓国語版も）: `home-guide.js` が、索引の `checkin_date` が合う試合だけホテルを読み、読んだファイルの `meta` も合うときだけ並べる。合わなければ「空室の情報は準備中です」。判定のファイルが読めなかったときも出さない。
  - 非表示の試合（`is_visible: false`）と同じく、`hotels/{match_id}.json` と索引の項目は消さない。週次の取得が正しい日付で書き直すと、生成（`away-guide.json`）と画面にまた出る。試合日も候補日も無い試合は週次の対象にならないので、日付（確定日か候補日）が入った次の週次の取得で載る。
  - `node tools/validate-hotels.js` は、ずれている試合を `WARNING` で出す（止めない。日程の取り込みは週次の取得より先に入るため）。
  - 確認: `tools/check-hotel-nights.mjs`（`npm run check:away` から呼ぶ）。判定そのもの（候補日・未定・月またぎ・当日泊だけのずれ）、本物の `away-guide.json` の `hotels_path` が判定どおりか、ホームの3ページが `hotel-nights.js` を `home-guide.js` より前に読むか。

### 会場・交通の追加

スタジアムが増えたら `stadiums.json` に最寄り駅の名前・座標とともに追加し、`away-transport.csv` に1行足す。交通のアフィリエイトリンクは `transport_label` と `transport_url`（https のみ）に手で入れる。

### A8.net の提携リンク（バス・宿の汎用リンク）

`public/data/affiliates.json` に、エアトリ（夜行・高速バス）とじゃらん（宿）のA8リンクと計測ピクセルを置く。`away-guide.js` が全試合に同じバスリンクを出し、じゃらんは楽天のホテル候補の下に汎用の宿リンクとして出す（ホテルが「準備中」の試合でも出る）。`rel="nofollow sponsored"`、ピクセルは1×1・alt空。`tools/validate-stadiums.js` が `px.a8.net` と `www*.a8.net/0.gif` 以外を拒否する。IDは公開されるものなのでコミットしてよい。

## ホーム観戦ガイド（2026-10-16 実装）

ホーム観戦ガイドとアウェイ遠征ガイドは、ページ上部の切り替え（`nav.guide-switch`、見た目は `away.css`、今いるページに `aria-current="page"`）で行き来できる（2026-10-16）。

サンガスタジアム by KYOCERA に来る人向けの独立ページ `public/home.html`（`assets/home-guide.js`、見た目は `away.css` を共有し `home.css` で足す）。対象は、アウェイから来るサポーター、遠方から泊まりで来る人、泊まらずにスタジアムの周りを歩きたい人（ページには書かない。2026-10-16に冒頭の一文を外した）。アウェイ遠征ガイドと同じく、日程ページからはリンクせず、入口の `tools.json` のカードからだけ辿れる。

### 中身と正本

| 欄 | 中身 | 正本 |
| --- | --- | --- |
| スタジアムへの行き方 | 京都駅（快速・普通・特急）・大阪方面・舞鶴方面（特急まいづる）・バス（京阪京都交通の観戦シャトルバス）・亀岡駅・車・帰りの案内、京都駅・大阪駅・西舞鶴駅からの経路（Googleマップ）、OpenStreetMap の地図。`access[].url` / `link_label` で案内へのリンクを付けられる | `public/data/home-guide.json` の `stadium` / `access` / `routes` |
| 車で来る | 先頭に公式の「試合の日はスタジアムに観客向けの駐車場が無い、公共交通機関で」（HTML に直接書く。2026-10-30）、続いて渋滞の注意。試合の日に停められる駐車場（SANGA CREW 会員の駐車場チケット＝Jリーグチケット、保津川下りの駐車場、イオン亀岡店）、予約サービス（akippa・タイムズのB・特P・軒先パーキングのサンガスタジアム周辺の検索結果）、コインパーキングのGoogleマップ検索（亀岡駅、離れて停めてJRで来る八木駅・嵯峨嵐山駅） | `parking`（`match_day_lots` / `services` / `coin_places`） |
| 試合の前後に亀岡を巡る | 亀岡市内に限る。写真は、亀岡市の画像オープンデータ「かめコレ」（CC BY 4.0）を960×540の WebP に縮めて `public/assets/home/` に置いたもの（スタジアム・保津川下り・トロッコ・出雲大神宮）を優先し、無いものは Wikimedia Commons の縮小画像（`upload.wikimedia.org/wikipedia/commons/thumb/…/960px-…`）を直接読む。作者・利用条件・出典（`source_label`）を写真の下に出す（`spots[].photo`、スタジアムは `stadium.photo`）。歩いて（保津川下り、丹波亀山城跡、亀岡市文化資料館）と、電車・バスで（トロッコ亀岡駅、出雲大神宮、鍬山神社、穴太寺、湯の花温泉）に分ける。亀岡駅からの直線距離はページで計算 | `spots`（`reach` が `walk` / `ride`）、`more_spots` |
| 亀岡のグルメ | 先頭に「スタジアムと周辺のグルメ」として、試合の日のスタジアムグルメ（コンコースの常設の売店とキッチンカー形式の店、外周のグルメ街道。京都サンガ公式ニュースへのリンク。2026/27はメインスタンド側にも拡大、選手コラボメニュー）、スタジアム1階のフードコート（Football Diner。結や・麺処つるり・Café de MOTHERS・縁・食ぱん道。試合のない日も営業）、かめきたサンガ広場の「かめおかecoマルシェ」（ホームゲームに合わせて開催）、亀岡市観光協会の「グルかめナビ」を出す（2026-10-28追加、`match_food`。座標は任意で、あれば地図のボタンを付ける）。続いて亀岡の名物（亀岡牛、丹波の地酒、京野菜と丹波の味、ぼたん鍋、直売所のたわわ朝霧）を紹介し、それぞれGoogleマップで探すボタンを付ける（京都サンガ公式のスタジアムグルメのページは2026-10-16にリンク切れだったので載せない）。スタジアム・亀岡駅周辺と湯の花温泉周辺のお店のGoogleマップ検索 | `specialties`（`map_query` / `map_label` / 任意の `photo`）、`food_places` |
| 泊まる | スタジアムのそばの2軒（ホテルルートイン京都亀岡駅前 187555、サンロイヤルホテル 亀岡駅前 181808）を、楽天トラベルの画像（`featured_hotels[].image_urls`。読めなければ次の候補、最後は絵。ルートインは楽天APIの画像が404のため、2026-10-16に楽天の宿ページの外観写真〈`trvimg.r10s.jp/share/image_up/…`〉を先頭に置いた。試合ごとの空室のカードでも、そばの2軒はこの `image_urls` を先に試す）と楽天トラベルの宿の案内（広告ではないリンク）で出し、次に亀岡市内（湯の花温泉）。じゃらんのA8リンク | `featured_hotels` |
| 試合ごとの空室 | サンガスタジアムのホーム戦（`venues` に書いた会場。ACLのホームも含む）ごとに前泊・当日泊 | `public/data/hotels/{match_id}.json`（楽天API） |

`home-guide.json` は手で書く。所要時間は目安で、運行・営業は公式を優先する旨をページに書いている。出典と確認日は `meta.sources`。`tools/validate-stadiums.js` が形・座標の範囲・`venues` が `matches.json` のホーム戦の会場にあること・そばの2軒のURLの形を確かめる。

案内（`home-guide.json`）・提携リンク・`matches.json`・`hotel-index.json` は同時に取り始める。行き方・駐車場・散策・名物・宿の本文は空のあいだ `min-height` を持ち、描いたら外す。試合一覧（`#homeList`）はアウェイ遠征ガイドと同じく、開いた試合のホテルが出るまで `.is-loading` を残す。高さの基準日は2026-10-27（390pxと、本文幅が760pxで頭打ちになる1366px）。

### 駐車場の予約サービスと提携リンク

2026-10-16に特P（とくぴー）と A8.net で提携し、`affiliates.json` の `parking_tokup` を `parking.services[tokup].affiliate_key` に書いた（PRの札つき。A8 のリンクは特Pのトップに飛ぶので、説明文で「サンガスタジアム」で検索するよう案内する）。akippa は2026-10-28に提携が承認され、`parking_akippa` に A8 のリンク（`&a8ejpredirect=` でサンガスタジアム周辺の一覧に飛ぶ形）を置いた。飛び先つきのリンクは `home-guide.js` と `validate-stadiums.js` で、飛び先が https のURLのときだけ通す。タイムズのB・軒先パーキングは提携なしで普通のリンク。以下は当初の記録：駐車場の4サービスは提携していなかったので、普通のリンクで出していた。紹介記事では akippa・特P が A8.net、軒先パーキングがバリューコマースで扱われていたとあるが、どれも数年前の情報で、現在の提携の可否は A8.net 等の管理画面で確かめる必要がある。提携した場合は、`affiliates.json` に A8 のリンクとピクセルを足し、`home-guide.json` の `parking.services[].affiliate_key` にそのキーを書くと、ページは PR の札を付けて提携リンクに切り替える（A8 のリンクは広告主が決めた着地ページへ飛ぶため、サンガスタジアム周辺の検索結果に飛ばせるかは別途確かめる）。

### 英語版・韓国語版（`home-en.html` / `home-ko.html`）

2026-10-28に、ホーム観戦ガイドだけ英語版と韓国語版を足した。言語は、ACLのホーム戦で残っている対戦相手（浦項・全北＝韓国）と、共通語としての英語から選んだ。

- 入口: 日本語版の右上に「English」「한국어」の2つ（`.lang-link`。2026-10-30に한국어を足した）。アウェイ遠征ガイドの右上と入口ページの見出しの下にも「English Match Day Guide」「한국어 직관 가이드」を置く（2026-10-30）。英語版・韓国語版は、日本語版の「ホーム／アウェイ」の切り替えの位置に「日本語・English・한국어」の切り替えを置く。アウェイ遠征ガイドは日本語だけなので、英語版・韓国語版からはリンクしない。3ページとも `<link rel="alternate" hreflang>` で互いを示し、`hreflang="x-default"` は英語版（2026-10-30）。`og:site_name` は「SANGA TOOLBOX」。
- 作り: 3ページとも `assets/home-guide.js` を使う。`<html lang>` が `en` / `ko` のとき `data/home-guide.{en,ko}.json` を読み、`guide` を `home-guide.json` に重ねる（文字列だけ。URL・座標・写真の場所は日本語版の値）。画面の文言は `T("キー", "日本語")` で引き、`ui` に訳が無ければ日本語が出る。大会名・対戦相手・食事条件は `names`、節・回戦は `ui.round_*` で訳す。
- 試合: 日本語版と同じく、これからのホーム戦（ACLに限らない）をすべて出す。
- 提携リンク: 特P・akippa と楽天トラベルのリンク・計測ピクセルは日本語版と同じものを使い、飛び先が日本語なので「(Japanese)」「(일본어)」と添える。宿は、日本語版のじゃらんの代わりに Agoda（A8.net で提携済み）を使う。Agoda は言語を指定しないURLにすると、見る人のブラウザの言語（英語・韓国語）で開く（2026-10-28 に Chromium で確認）。`affiliates.json` の `lodging_agoda`（亀岡の宿の一覧 `https://www.agoda.com/search?area=547159`）を「ほかの宿を探す」に、`lodging_agoda_187555` / `lodging_agoda_181808`（そばの2軒の宿ページ）を `home-guide.json` の `featured_hotels[].agoda_key` に書き、英語版・韓国語版だけ「View on Agoda」のボタンを出す。3本とも同じ提携（a8mat が同じ）なので、計測ピクセルは a8mat ごとに1回だけ置く。2026-10-28 に英語環境で確かめたところ、楽天トラベルの提携リンクは日本語の宿ページに着き（ページ上部の「English」は英語版サイト `travel.rakuten.com` のトップへ飛ぶ）、じゃらんは日本語のトップに着いて「Go To English Site」の案内が出た。
- 検証: `tools/validate-stadiums.js` が、訳の `guide` が日本語版と同じ形（配列の件数、`id` の並び）で、訳してよいキー（name・text・label など）だけを書き換えていること、`ui` が `home-guide.js` の `T()` のキーと過不足なく一致し `{0}` などの差し込みが揃っていること、`names.competitions` が全大会を持つことを確かめる。これからのホーム戦の対戦相手に訳が無いときは警告だけ出す（日程の取り込みを止めない）。
- 訳の品質: 韓国語は機械的に作った訳で、ネイティブの確認はまだ（2026-10-30に足した韓国語の文〈h1・title・meta description・チケットの案内・ACL の会場の注・行き方の要約・駐車場欄の先頭・試合一覧の注・「한국어 직관 가이드」〉は、同日にネイティブの確認を受けて直した＝ネイティブ確認済み。案内文の語尾は「~해 주세요」「~바랍니다」にそろえた。見出しはネイティブの助言で「관전 가이드」から、現地観戦の意味がはっきりしてファンに親しまれている「직관 가이드」に変えた。行き方の「자동차로」の行の短い文「아래 ‘자동차로 오는 경우’를 참고해 주세요.」は確認後に足したもので未確認。それより前〈10/28〉の訳は「~하세요」が残っており未確認）。日本語版の案内を直したときは、英語版・韓国語版の同じ位置も直す（直し忘れても日本語版の値は崩れないが、古い訳が残る）。2026-11-16に足したチケット案内2件は、同日ネイティブ確認済み。ぴあは「티켓피아에서 예매 (영어)」（補足「교토 산가 티켓을 영어로 예매할 수 있는 페이지입니다。」）。J.LEAGUE のタイトルは「일본 방문객을 위한 J리그 티켓 안내 (영어)」のまま、補足は「일본을 방문해 경기를 직관하려는 분들을 위한 J리그 공식 안내입니다。」。
- OGP画像は日本語版と同じ `assets/ogp/home.jpg`（文字は日本語。2026-10-30に確認: 「ホーム観戦ガイド」「サンガスタジアムへの行き方、散策、亀岡の宿。」「京都サンガF.C.の公式サイトではありません」が日本語で入っている。英語・韓国語の画像は作っていない）。
- 見出し・説明（2026-10-30）: h1 は英語版「Sanga Stadium Match Day Guide 2026/27」、韓国語版「산가 스타디움 직관 가이드 2026/27」（title・og:title・og:image:alt とそろえる。3ページとも年度の `span` の前に半角スペースを入れ、読み上げ・検索でも語が切れる）。英語版・韓国語版の meta description は、亀岡・Kyoto Stadium・京都駅から JR 嵯峨野線で約20分・徒歩3分・試合日は駐車場なし、を先に書き、広告は最後に短く。韓国語版は「산가」「상가」の両表記が検索されるので description に両方を入れた。本文の PR 表記は消さず、位置も変えていない。
- 静的な行き方の要約（2026-10-30）: 3ページとも `#access` の見出しの下に、HTML に直接書いた要約（`.home-access-static`）を置く。中身は、ACL の会場表記の注、京都駅→JR嵯峨野線で亀岡駅まで約20分→徒歩約3分、試合日はスタジアムに観客向けの駐車場が無いこと、サンガスタジアム公式「交通アクセス」へのリンク。「試合日は駐車場なし」は、この要約と駐車場欄の先頭の2か所だけに書き、JS で描く行き方の一覧の「車で」の行は「下の『車で来る』を見てください」だけにした（3言語とも。2026-10-30）。JavaScript が動かなくても読め、描画後は下の `#accessBody` が詳しい案内（快速・普通・特急、大阪・舞鶴・バスなど）を足す。読み込み前の高さの予約（`#accessBody:empty` などの `min-height`）は、head の先出しスクリプトが付ける `<html data-motion>` があるときだけ効かせ、JavaScript が動かないときに空白だけが残らないようにした。
- ACL の会場名（2026-10-30）: AFC の大会では会場が正式名称の「京都府立京都スタジアム」、英語では「Kyoto Stadium」で載る（2026-10-30確認。AFC 公式の日程表PDFで京都のホーム戦が「Kyoto Stadium, Kyoto」、J.League の英語ページで「KYOTO STADIUM」。京都サンガ公式の試合日程・ACLE特設ページは「京都府立京都スタジアム」）。同じ施設だと、(a) 行き方の要約の先頭と、(b) 試合一覧の `venue` が「京都府立京都スタジアム」の行の見出し（`.m-venue`、`T("venue_afc")`）に書く。
- 駐車場（2026-10-30）: `#parking` の先頭に、公式（サンガスタジアム「交通アクセス」）の「Jリーグ試合日やイベント時は主催者・関係者専用、お客様向け駐車場は無い、公共交通機関で」を HTML で置き（`.parking-official`）、試合日に停められる駐車場・予約サービス（PR）はその下。同じ内容だった `parking.notes` の1件目は消した（訳の2ファイルも同じ位置を消した）。
- 公式のチケット案内（2026-11-16）: 英語版・韓国語版の PR 表記の下に `.home-ticket` を3つ置く。どれも `target="_blank"` `rel="noopener noreferrer"`。アフィリエイトではない。日本語版には置かない。
  1. クラブの英語チケット案内 `https://www.sanga-fc.jp/ticket/english_ticket_page`（席種・価格・ユニフォームの決まり）。韓国語版には韓国語の公式案内が無いのでブラウザ翻訳で、と添える。
  2. チケットぴあの英語購入ページ `https://quick.pia.jp/kyotosanga_en/`（京都サンガの試合チケットを英語で買う。2026-11-16に 200。題は「KYOTO SANGA F.C. Official Ticket Site | Buy Matchday Tickets」。utm などのトラッキング用クエリは付けない）。
  3. J.LEAGUE 公式の訪日客向けチケット案内 `https://www.jleague.jp/en/special/clubtickets-lp/`（2026-11-16に 200。題は「Buy tickets to watch football in Japan! | J.LEAGUE」。トラッキング用クエリは付けない）。
  韓国語版の2と3は、リンク先が英語ページだと「(영어)」で示す。表示文言は2026-11-16ネイティブ確認済み（上の「訳の品質」）。
- クラブ英語チケットページのURL（2026-10-30。2026-11-16も末尾なしの URL が 200）: 上の1。**末尾スラッシュ付きは 500 になるため、末尾スラッシュなしの https・`www` 付き URL を使う（2026-10-30 確認）。** 公式サイトが一時止まって復旧した 2026-10-30 16:58 ごろ、`https://sanga-fc.jp/ticket/english_ticket_page/` と `https://www.sanga-fc.jp/ticket/english_ticket_page/` は `http://www.sanga-fc.jp/ticket/english_ticket_page` へ転送されたあと 500 になり、`https://www.sanga-fc.jp/ticket/english_ticket_page` は 200 で英語チケットページ（題は「BUY TICKET \| Enjoy Football at SANGA STADIUM by KYOCERA」）が出た。同日 17:03 の再確認では、末尾スラッシュ付きも http を経て末尾なしの https へ戻り 200 になったが、転送が http を経由して安定しないので、リンクは末尾なしのまま。PR #373 時点の「`www` の無い URL は末尾 `/` 付きへ転送され英語ページが出る」という説明は、この確認で置き換えた。

### ホテルの取り方（`build_match_hotels.py --all-home`）

- 1泊ごとに `search_areas` の順に検索する。先頭は `stadium`（スタジアムから半径3km。そばの2軒はここで見つける）、次は `kameoka`（湯の花温泉から半径3km）。区域ごとに安い順で6件まで、重なりは先の区域に残す。
- 並びは、そばの2軒（`featured_hotels` の順、`featured: true`、`area: "stadium"`）→ スタジアム周辺のほかの宿 → 湯の花温泉（`area: "kameoka"`）。1試合4回のAPI呼び出し。
- そばの2軒が取得時点で空いていないときも、ページは2軒を先頭に「取得時点では2名の空室が見つかりませんでした」として出す（知りたいことなので隠さない）。
- `is_visible: false` の試合は取らない（`upcoming_home()` は以前から除いていた。2026-12-10 にアウェイと同じ `is_hidden()` にまとめ、`check_skip_hidden.py` で固定した。「アウェイ遠征ガイド」の「更新」）。
- `hotels-sync.yml` は `--all-away --all-home` で両方を週1回取り直す。チェックイン日が今日以前の泊は取り直さず前回のリストを残す規則（「アウェイ遠征ガイド」の「更新」）は、ホーム戦にも同じに効く。そばの2軒が「空室が見つかりませんでした」になっている前回も、そのまま残る。
