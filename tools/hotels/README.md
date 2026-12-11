# Hotels Tooling

Rakuten Travel API を使ったホテル候補データの生成基盤です。

このディレクトリは `Sanga` 本体に同居する生成ツール置き場です。`public/data/` に載せるホテル候補の取得・整形を受け持ちます。API 仕様の確認には別リポジトリ `jleague_hotel_` を使ってきました。

## 現在の状態（2026-12-11確認）

手順の正は `docs/hotels-operation-flow.md` の「アウェイ遠征ガイド」「ホーム観戦ガイド」の節です。ここには要点だけを書きます。

- `build_match_hotels.py` は楽天トラベルの実API（VacantHotelSearch）から、試合ごとの前泊・当日泊のホテル候補を取る（`--match-id` / `--all-away` / `--all-home`）。`--all-away` は試合日が今日より先の国内アウェイ戦（ACLは除く）、`--all-home` はサンガスタジアムのホーム戦で、検索区域とそばの2軒は `public/data/home-guide.json` から読む。どちらも `matches.json` で `is_visible: false`（非表示）にした試合は取らない（2026-12-10 から）。`--match-id` で明示した非表示の試合は取るが、標準エラーに `注意: {id} は is_visible: false（非表示）です` と出す。非表示にする前に取った公開JSONと索引の項目は自動では消さない（ガイド側が `is_visible` で除く）。
- 書き出し先は `public/data/hotels/{match_id}.json` と `public/data/hotel-index.json`。表示先はアウェイ遠征ガイド（`public/away.html`）とホーム観戦ガイド（`public/home.html`、英語版・韓国語版）。2026-12-10 時点で索引には33試合分が入っている。
- 取り直しは `.github/workflows/hotels-sync.yml` が毎週月曜に行う（cron は 10:00 JST。GitHub 側の遅れで、実際の開始は夕方になることが多い）。`build_match_hotels.py --all-away --all-home` → `node tools/generate-away-guide.js` → `npm run fix:asset-versions` → `npm run check:static` の順に動き、`public/` に差分があれば下書きPRを作る。デプロイはしない。
- 試合日が動いた・未定になった試合で、宿泊日（前泊＝前日、当日泊＝試合日）が日程と合わない宿はガイドに出さない（2026-12-11 から。判定は `public/assets/hotel-nights.js`、生成は `tools/generate-away-guide.js`、ホームは `home-guide.js`）。ファイルは消さず、週次の取得が正しい日付で書き直すとまた出る。試合日も候補日も無い試合は `--all-away` / `--all-home` の対象外で、日付が入った次の週次で載る。詳しくは `docs/hotels-operation-flow.md` の「宿泊日が日程と合わない宿は出さない」。
- ホテルのリンクは、楽天がアフィリエイトIDつきで返した `hotelInformationUrl` をそのまま使う。ホテルのリンクのクリックは計測していない。
- 認証情報は環境変数 `RAKUTEN_APP_ID` / `RAKUTEN_AFFILIATE_ID` / `RAKUTEN_ACCESS_KEY`。ワークフローでは GitHub Secrets から渡し、手元では `tools/hotels/.env` に置ける（`rakuten_client.py` が `load_dotenv()` で読む）。API が許可サイトを判定する Origin ヘッダーは既定で `https://sangasanga.stars.ne.jp`、別ドメインなら `RAKUTEN_ORIGIN` で変える。`RAKUTEN_REFERER` は任意。

**取り直すのは、チェックイン日が今日（Asia/Tokyo の暦日）より先の泊だけ**（2026-11-24 から）。前泊・当日泊を別々に判定し、チェックイン日が今日以前の泊は API を呼ばず、`public/data/hotels/{match_id}.json` の前回の配列をそのまま残す（VacantHotelSearch は取得時点の空室しか返さず、当日以降に取り直すと候補が減るため）。前回が無い・日付が違うときは0件にし、宿を作らない。基準日は `--today YYYY-MM-DD` で固定できる。確かめるのは `check_keep_past_nights.py`（`npm run check:away`。実APIなし）。

## PR #122 時点の注意（履歴。現在の挙動ではない）

当時このディレクトリは初期スキャフォールドで、`build_match_hotels.py` は楽天 API の実レスポンスではなく固定のサンプルホテルを出力していた。楽天取得結果の変換、宿泊日ルール、スタジアム座標、公開 JSON の必須項目は、その後 2026-10 のアウェイ遠征ガイドで決まった（`docs/hotels-operation-flow.md`）。

## 流れ

1. 認証情報を環境変数か `tools/hotels/.env` に置く（ワークフローでは GitHub Secrets）
2. 必要なときだけ `investigate.py` で API の応答を確かめる
3. `build_match_hotels.py` で `public/data/hotels/` と `public/data/hotel-index.json` を更新する
4. `node tools/generate-away-guide.js` と `npm run fix:asset-versions` で遠征ガイドのJSONと版数を揃え、`npm run check:static` で確かめる

`.env` は Git に含めないでください（`.gitignore` で除外済み）。設定例は `.env.example` のみ管理します。

## ファイル役割

- `rakuten_client.py`: Rakuten Travel API 呼び出し（認証情報と Origin ヘッダー）
- `models.py`: 内部データ構造
- `public_schema.py`: `public/data` 向け JSON 変換
- `investigate.py`: 調査・疎通確認用 CLI
- `build_match_hotels.py`: 公開データ生成エントリポイント
- `check_keep_past_nights.py`: 今日以前の泊を取り直さないことの確認（実APIなし）
- `check_skip_hidden.py`: 非表示（`is_visible: false`）の試合を `--all-away` / `--all-home` で取らないことの確認（実APIなし）
- `_bootstrap.py`: パッケージとして入れなくても各スクリプトを動かすための補助
- `requirements.txt`: 依存（`requests`、`python-dotenv`）

## メモ

- 認証情報は Git に含めない。公開JSONにはリンクに含まれるアフィリエイトIDだけが載る（楽天が返すURLそのまま）
- `jleague_hotel_` は当面、API 調査と仕様検証の母艦として残す

## 実行例

週次と同じ取り直し（実APIを呼ぶ。認証情報が要る）:

```bash
pip install -r tools/hotels/requirements.txt
```

```bash
python tools/hotels/build_match_hotels.py --all-away --all-home
```

```bash
node tools/generate-away-guide.js
```

```bash
npm run fix:asset-versions
```

```bash
npm run check:static
```

`build_match_hotels.py` は `public/data/hotel-index.json` と `public/data/hotels/` を書き換えます。実行後は `git diff public/data/hotel-index.json public/data/hotels/` で、公開してよい内容か確認してください。`--match-id` で試合日を過ぎた試合を指定すると、2泊とも取り直さず前回のリストを残します。前回のファイルが無い（または日付が違う）ときは0件のファイルを作り、索引にも加えます（`docs/hotels-operation-flow.md` の「更新」）。

API を呼ばずに確かめるだけなら:

```bash
python3 tools/hotels/check_keep_past_nights.py
```

```bash
python tools/hotels/build_match_hotels.py --all-away --response-file tools/fixtures/hotels/vacant-hotel-search.sample.json
```

`--response-file` を付けても書き出し先は `public/data/` のままです（作り物の応答なので、宿は本物ではない）。確かめたら `git checkout -- public/data/hotel-index.json public/data/hotels/` で戻し、コミットしないでください。

API の応答を調べるとき（1回の実行で大人の人数を変えた3通りを1秒おきに呼ぶ）:

```bash
python tools/hotels/investigate.py --name kyoto --lat 35.016 --lon 135.768 --checkin 2026-12-19 --checkout 2026-12-20
```

応答は既定でリポジトリ直下の `data/api_samples/{name}_variant{0,1,2}.json` に保存されます（`--data-dir` で変更可）。このディレクトリは `.gitignore` に入っていないので、コミットしないでください。
