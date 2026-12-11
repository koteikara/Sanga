# 日程データ監査メモ

このドキュメントは、`public/data/matches.json` を中心に日程データの誤りを見つけやすくするための確認観点と記録欄をまとめるものです。手書き日程カードが残っている期間は `public/sanga202627season.html` との照合も行います。

## 目的

* GitHub Pagesや本番反映前に、日程・対戦相手・会場などの入力誤りを早期に見つける。
* JSON化した日程データと、移行前の手書きHTMLカードの差分を確認しやすくする。
* 手書きHTMLカード削除後は、`matches.json` 自体の検証とGitHub PagesでのJSON由来表示確認を重視する。
* 誤りを見つけた場合に、修正前の状態・確認元・対応状況を残せるようにする。

## 確認対象

* `public/data/matches.json`
* `public/sanga202627season.html` 内の既存手書き日程カード（残っている場合のみ照合対象）
* GitHub Pagesで表示されるJSON由来の日程カード
* 必要に応じて、京都サンガF.C.公式サイト、Jリーグ公式サイト、各大会公式サイトなどの公開情報

## 基本確認コマンド

```bash
node tools/validate-matches.js
node tools/export-matches-review.js
```

`tools/export-matches-review.js` は、`matches.json` からMarkdown形式の確認用一覧を標準出力へ出します。ファイルに保存して確認する場合は、次のように実行します。

```bash
node tools/export-matches-review.js > /tmp/sanga-matches-review.md
```

## 日程データ確認の観点

### 1. JSON構造

* `matches` が配列になっているか。
* 件数がJ1リーグ38試合分になっているか。
* `id` が `sec01` から `sec38` まで重複なく並んでいるか。
* `round`、`opponent`、`home_away`、`venue`、`status` など、画面表示に必要な項目が空になっていないか。

### 2. 日付

* `match_date` がある場合、`YYYY-MM-DD` 形式になっているか。
* `date_candidates` がある場合、各値が `YYYY-MM-DD` 形式になっているか。
* `date_candidates` の日付が昇順になっているか。
* `match_date` と `date_candidates` が同時に入っていないか。
* 日付が対象期間 `2026-08-01` から `2027-06-30` の範囲に収まっているか。
* 未確定日程は、単一日付を確定扱いにしていないか。

### 3. 手書きHTMLカードとの照合（存在する場合）

手書きHTMLカードが残っている間は、移行確認として次を照合します。手書きHTMLカードを削除した後は、この照合はスキップし、`matches.json` 単体の検証とGitHub Pagesでの表示確認を優先します。

* `data-id` とJSONの `id` が一致しているか。
* `.sec` とJSONの `round` が一致しているか。
* `.team` とJSONの `opponent` が一致しているか。
* `home` / `away` クラスとJSONの `home_away` が一致しているか。
* `.place` とJSONの `venue` が一致しているか。
* `.note` とJSONの `note` 先頭の `※数字` が一致しているか。

### 4. 注記

* `note` がある場合、画面表示用の `※数字` が先頭から判別できるか。
* 同じ注記番号の意味が、HTML下部の凡例と矛盾していないか。
* 注記が必要な試合で、JSONまたはHTMLのどちらか片方だけに注記番号が入っていないか。

### 5. GitHub Pagesでの表示確認

* JSON由来の日程カードが初期表示されるか。
* カードクリック状態、枠色変化、LocalStorage保存が動作するか。
* 手書き表示が残っている場合は、同じ試合IDで状態が共有されるか。
* 手書きHTMLカード削除後も、JSON由来表示だけで日程、対戦相手、会場、注記が確認できるか。

### 6. 公開情報との目視確認

* 対戦相手、ホーム/アウェイ、会場、開催日候補が公式情報と一致しているか。
* ACL Elite、ルヴァンカップ、天皇杯など他大会都合による注記が公式発表と矛盾していないか。
* 情報が未確定の場合、`status: "tentative"` や注記で未確定であることが分かるか。
* 出典URLを更新する場合は、公式サイト等のURLを `source_url` に残せるか。

## 誤りが見つかった場合の記録欄

| 記録日 | ID | 項目 | 現在の値 | 正しい可能性がある値 | 確認元URL・資料 | 状況 | メモ |
| --- | --- | --- | --- | --- | --- | --- | --- |
| YYYY-MM-DD | secXX | 例: match_date | 例: 2026-08-08 | 例: 2026-08-09 | https://example.com/ | 未対応 / 確認中 / 修正済み | 例: GitHub Pages表示で違和感を確認 |
| 2026-06-18 | sec16 | date_candidates | 2026-12-16 / 2027-04-14 | 未定（候補日は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | GitHub PagesのJSON表示で日付が出ていたため、カード表示用の日付候補から外し、注記でのみ確認できる状態に修正。 |
| 2026-06-18 | sec25 | date_candidates | 2027-03-10 / 2027-02-24 | 2027-03-10（2/24は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記付き日程は注釈のみに表記する方針に合わせ、注記内の日付を候補日から除外。 |
| 2026-06-18 | sec26 | date_candidates | 2027-03-13 / 2027-03-14 / 2027-03-03 / 2027-04-07 | 2027-03-13 / 2027-03-14（3/3、4/7は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記内の日付を候補日から除外し、昇順不整合も解消。 |
| 2026-06-18 | sec31 | date_candidates | 2027-04-24 / 2027-04-25 / 2027-04-01 / 2027-04-07 | 2027-04-24 / 2027-04-25（4/1、4/7は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記内の日付を候補日から除外し、昇順不整合も解消。 |
| 2026-06-18 | sec32 | date_candidates | 2027-04-29 / 2027-05-19 | 2027-04-29（5/19は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記付き日程は注釈のみに表記する方針に合わせ、注記内の日付を候補日から除外。 |
| 2026-06-18 | sec33 | date_candidates | 2027-05-03 / 2027-05-04 / 2027-05-05 / 2027-05-26 | 2027-05-03 / 2027-05-04（5/5、5/26は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記付き日程は注釈のみに表記する方針に合わせ、注記内の日付を候補日から除外。 |
| 2026-06-18 | sec34 | date_candidates | 2027-05-09 / 2027-04-21 / 2027-05-12 / 2027-05-19 / 2027-06-02 | 2027-05-09（4/21、5/12、5/19、6/2は注記のみ） | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 注記内の日付を候補日から除外し、昇順不整合も解消。 |
| 2026-06-18 | JSON由来表示 | 年見出し | JSON表示に2026/2027の年区切りなし | 手書き表示と同じく2026/2027の年見出しを表示 | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | JSON由来カード生成時に開催年ごとの `.year` 見出しを挿入するよう修正。 |
| 2026-06-18 | sec16 | validate-matches | tentativeなら日付なしでも検証通過 | tentative・日付なし・※数字注記ありの場合だけ未定日程として検証通過 | https://www.sanga-fc.jp/news/detail/21152 | 修正済み | 第16節のような公式表「未定」日程を許容しつつ、注記なしの未定データは検出できるよう調整。 |
| 2026-08-20 | sec20 | match_date / date_candidates / status | 2026-09-19 / confirmed | 未定（2026-12-19 候補） / tentative | https://www.jleague-ticket.jp/sales/perform/2630702/001 | 修正済み | 誤った日付で確定状態になっていたため、正しい状態に修正。date_candidates に2026-12-19を設定し、statusをtentativeに戻す。matches.jsonの配列も日付順にソート。 |
| 2026-11-11 | acl-md8 | venue | タマサートスタジアム | パトゥムターニー・スタジアム（True BGスタジアム） | https://x.com/ThaiFootballs/status/2120056622617969015 | 修正済み | 日時は 2027-02-16 19:00 のまま。ポートFC公式サイト（portfcofficial.com）と公式SNS、AFC公式の日程表（2026-08-18時点のPDFはタマサートのまま）に、この試合の会場変更が載ったページは見つからなかった。京都サンガ公式（https://www.sanga-fc.jp/news/detail/21321 と https://www.sanga-fc.jp/acle26-27）は 2026-11-11 時点で旧会場のまま。出典は、ポートFCの発表を伝えた上記の投稿。以前の日程出典 https://www.sanga-fc.jp/news/detail/21321 は会場が古いので source_url から外した。住所・座標は未確認のため足していない。 |
| 2026-11-24 | acl-md8 | source_url / source_checked_at | https://x.com/ThaiFootballs/status/2120056622617969015 / 2026-11-11 | https://www.sanga-fc.jp/acle26-27 / 2026-11-24 | https://www.sanga-fc.jp/acle26-27 | 修正済み | 京都サンガ公式のACL特設サイトが 2026-11-24 に新しい会場（「パトゥム・ターニー・スタジアム（タイ）」、2.16 TUE 19:00 日本時間）を載せたので、出典をX投稿から特設サイトに戻した。会場名と日時は変えていない。 |
| 2026-12-11 | sec21〜sec24・sec27〜sec30・sec34・sec36 | match_date / date_candidates / kickoff_time / status | 候補日（2日）または1日の候補 / 時刻なし / tentative | 公式記事の開催日とキックオフ時刻 / confirmed | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 京都サンガ公式「2026/27明治安田J1リーグ」後半戦日程決定のお知らせ（2026-12-11）に合わせた。会場の表記は変えていない（記事の「サンガS」はこれまでどおり「サンガスタジアム」）。 |
| 2026-12-11 | sec25 | match_date / date_candidates / kickoff_time / status / note | 候補 2027-03-10 / ※1（2/24開催の可能性） / tentative | 2027-02-24 19:00 / 注記なし / confirmed | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 注記にあった 2/24(水) に決まった。日付順に合わせて、配列の位置を sec22 の後ろへ移した。 |
| 2026-12-11 | sec38 | kickoff_time / status | 時刻なし / tentative | 14:00 / confirmed | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 日付 2027-06-06 は変わらない。 |
| 2026-12-11 | sec26・sec35・sec37 | note / source_url | Jリーグ発表の注記（sec35・sec37 はなし） | 公式記事の注記 ※1（sec26）、※4（sec35）、※3（sec37） | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 候補日は2日のまま（3/13・14、5/15・16、5/29・30）。時刻は未定。status は tentative のまま。 |
| 2026-12-11 | sec31 | match_date / date_candidates / kickoff_time / note | 候補 2027-04-24・25 / 時刻なし / Jリーグ発表の※3 | 2027-04-24 15:00 / 公式記事の ※2（ACL Elite準々決勝に進んだ場合は 4/1(木)19:00） | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 京都はACL Elite出場クラブで、準々決勝に進むと日付が変わるため、status は tentative のままにした。 |
| 2026-12-11 | sec32・sec33 | date_candidates / note | 候補 2027-04-29（sec32）、2027-05-03・04（sec33） / Jリーグ発表の注記 | 候補日なし（未定） / 公式記事の ※3 | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 公式記事で開催日・時刻とも「未定」。ACL Elite R16、ルヴァン杯準決勝、ACL Two準決勝のいずれかの終了後に決まる。 |
| 2026-12-11 | sec16 | source_url / source_checked_at | https://sanga-fc.jp/news/detail/21194 / 2026-08-25 | https://www.sanga-fc.jp/news/detail/22212 / 2026-12-11 | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | 2027-04-14 19:00 サンガスタジアムは変わらない。後半戦の記事でも同じ日程を確かめたので出典を差し替えた。 |
| 2026-12-11 | 年間スケジュール 凡例 | `public/sanga202627season.html` の注記の凡例 | Jリーグ発表の ※1〜※6 | 公式記事の ※1〜※4 | https://www.sanga-fc.jp/news/detail/22212 | 修正済み | カードの「※数字」は matches.json の note から出るので、凡例も同じ番号に揃えた。 |

## 修正時の注意

* 誤りを修正する前に、確認元URLまたは確認資料を記録する。
* `public/data/matches.json` を修正する場合は、手書きHTMLカードとの差分が意図したものか確認する。
* 手書きHTMLカードを修正する場合は、スマートフォン幅で表示崩れがないか確認する。
* 本番サーバーへのアップロードは、明示的な指示がある場合のみ行う。
* 認証情報、Secrets、`.env`、サービスアカウントJSONなどは作成・保存しない。
