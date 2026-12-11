> [!NOTE]
> この文書は、過ぎた締切が再抽出されて購読フィードの墓標が `CONFIRMED` に戻った不具合の修正指示です。#412 でマージ済みです。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/supporter-timeline-design.md`（過ぎた予定は公開しない、墓標）
> 移動元: `/workspace/sanga/instructions/fix-past-deadline-ics-revival.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# 指示: 過ぎた締切の再抽出で ICS の墓標が CONFIRMED に戻る不具合を直す

対象リポジトリ: `koteikara/Sanga`（`main` から作業する）
依頼者: Kou（指示と監査。実装は Claude Code / Codex が行う）
作成日: 2026-11-23（Asia/Tokyo）

**この指示は実装用です。** コードを直して下書きPRまで作ってよい。ただし **PR #409 は触れない**（ブランチを更新しない、閉じない、マージしない、コメントで「直した」と書かない）。**デプロイしない。シークレットをログやPR本文に出さない。**

---

## 目的

チケット販売スケジュールの自動取り込み（`.github/workflows/ticket-sales-sync.yml`）で、すでに過ぎた締切が再抽出されたとき、公開JSONに生きた予定として復活せず、購読フィード（`public/timeline-events.ics`）でも `STATUS:CANCELLED` のまま残るようにする。

きっかけは 2026-11-23 の [PR #409](https://github.com/koteikara/Sanga/pull/409) 監査。公式 [22070](https://www.sanga-fc.jp/news/detail/22070) の応募期間は「本日～11/12(木)12:00」なのに、#407 で CANCELLED にした同一UIDが、再抽出によって `CONFIRMED`・`SEQUENCE:0` に戻っていた。Kou はマージせず、同期ロジックの修正を選んだ。

#409 自体は直さない。修正は `main` からの別ブランチ・別の下書きPRにする。直ったあと、次の同期PR（または作り直した #409）を公式ページと照らして再監査してからマージする。

---

## 現状と原因

### 同期の流れ（いまの実装）

1. `.github/workflows/ticket-sales-sync.yml` が公式ニュース一覧を取り、`docs/sheets/news.current.csv` を更新する（`tools/fetch-news-list.js` → `tools/parse-news-list.js`）。
2. `tools/fetch-news-articles.js` の `pick()` が、一覧のうち本文を取る記事を選ぶ。
   - 試合の窓: `DEFAULT_WITHIN_DAYS = 21`（`--within`）。試合日まで21日以内なら種類を問わず選ぶ。
   - 公開日の窓: `DEADLINE_WITHIN_DAYS = 30`（`--deadline-within`）。`DEADLINE_KINDS`（`tools/news-kinds.js`: 応募・抽選 / 交通・駐車）だけ、公開日から30日以内なら、試合が21日より先でも選ぶ。試合が終わっていれば選ばない。
   - 最後に `MAX_ARTICLES = 25` で切る。並びは「試合の窓が先、そのあと公開日の窓（新しい順）」。
3. `tools/parse-news-times.js` の `build()` / `extract()` が、取得したHTMLから日時を読み、`docs/sheets/news-times.current.csv` を作る。重複排除は **同じ記事・同じ試合・同じ種類・同じ時刻** だけ（`event_id` は `news-{article_id}-{matchId}-{slug}-{stamp}`）。記事が違えば、同じ締切でも別UIDになる。
4. `npm run generate:timeline:public` が次を順に走らせる。
   - `tools/generate-calendar-events.js` の `buildNewsTimes()` が news-times の各行をイベントにする。ここで **常に** `status: 'confirmed'`、`is_visible: true` を付ける。締切がすでに過ぎているかの判定は無い。
   - 同じファイルの `applyVersions()` が `calendar_sequence` を決める。参照するのは **前回の `public/data/calendar-events.json` だけ**（`readPrevious()`）。前回JSONにそのUIDが無ければ **必ず `calendar_sequence = 0`**。コメントには「SEQUENCE は同じUIDに対して下がってはいけず」とあるが、ICS側の前回値は見ていない。
   - `tools/build-ics-feed.js`（`--feed events` → `public/timeline-events.ics`）が、JSONのうち `derived_from` がある行を live にする（`FEEDS.events.select`）。`is_visible` は見ていない。
   - 前回ICSにあって今回 live に無いUIDは `tombstonesFor()` が `STATUS:CANCELLED` にする。版は墓標になった一度だけ +1 し、すでに墓標なら版を持ち越す（`docs/supporter-timeline-design.md`「墓標の作り」）。
   - **一度墓標になったUIDが再び live に戻ると、墓標は出ず、JSONの `calendar_sequence` がそのまま使われる。**

過ぎた締切が公開JSONから消えるのは、「時刻が過ぎたから」ではない。「news-times から行が落ちた（本文を取らなかった）から」である。ソースに残っている過ぎた締切（例: main 上の 22122、22125、22126）は、いまも JSON で `confirmed` / `is_visible: true`、ICS で `CONFIRMED` のままである。

### なぜ 22070 が復活したか（実測）

UID は `news-22070-sec19-entry-1200`。公式記事 22070 は千葉戦（sec19、試合日 2026-12-13）のスカイボックス招待で、応募締切は **2026-11-12 12:00 JST**。22071 は同じ日・同じ締切の別記事（プレミアムシート招待）で、UID は `news-22071-sec19-entry-1200`。

**#407 時点（同期日 2026-11-21、main の news.current.csv で `pick()` を再現）**

- 千葉戦まで22日で、試合の窓（21日）に入らない。22070 / 22071 は公開日の窓（公開日 11/9、経過12日 ≤ 30）だけで候補になる。
- 試合の窓の記事が先に並ぶため、25本上限の最後（24番目、0始まり）が 22071、**26本目の 22070 は `MAX_ARTICLES` で落ちる。**
- その結果、22071 は news-times に残り、JSON/ICS では `CONFIRMED`（締切はすでに過ぎている）。
- 22070 は news-times から消え、JSON からも消える。`tombstonesFor()` が ICS で `STATUS:CANCELLED`・`SEQUENCE:1` の墓標を残す。これが #407 で「22070 の締切を CANCELLED にした」理由である。22070 自体は当時も `news.current.csv` に残っていた。

**#409 時点（同期日 2026-11-23）**

- 公式一覧から 22071 が落ち、PR 側の `news.current.csv` には 22070 だけが残る。
- 千葉戦まで20日になり、**試合の窓に入る。** 上限25には余裕がある（PR側の候補は20本）。22070 の本文が再び取られる。
- `parse-news-times.js` が、すでに過ぎた 11/12 12:00 を `news-22070-sec19-entry-1200` として書き出す。
- `buildNewsTimes()` が `confirmed` / `is_visible: true` でJSONに戻す。
- `applyVersions()` は前回JSONにUIDが無いので `calendar_sequence = 0` にする。
- `build-ics-feed.js` はこれを live と見なし、前回の CANCELLED（SEQUENCE 1）を捨て、`STATUS:CONFIRMED`・`SEQUENCE:0` で上書きする。

つまり原因は次の組み合わせである。

1. 本文取得の窓と25本上限で、同じ締切の別記事UIDが「取られる / 落ちる」を行き来する。
2. 生成側は「締切がすでに過ぎているか」と「前回ICSで CANCELLED だったか」を見ない。
3. 前回JSONに無いUIDは SEQUENCE を 0 から始めるため、墓標の版より下がる。

記事の再取得そのもの（21日窓に入ったこと）は、仕様どおりの選別結果である。直すのは「再抽出されたあとの公開JSONとICSの扱い」である。試合の窓や `MAX_ARTICLES` を広げる必要は、この不具合の必須修正ではない。

---

## 仕様

次を満たすこと。将来の（まだ過ぎていない）予定の見え方・版の上がり方は変えない。

1. **同期時点ですでに過ぎている締切・終了時刻のイベント**（特に `docs/sheets/news-times.current.csv` 由来、`derived_from` があるもの）は、記事が再抽出されても、公開の生きた予定にしてはいけない。
   - 公開JSONでは `is_visible: false` にするか、イベント配列に出さない。
   - `public/timeline-events.ics` では `STATUS:CANCELLED` のままにする。`CONFIRMED` に戻してはいけない。
   - 判定は Asia/Tokyo。応募の締切は `starts_at` がその期限（`buildNewsTimes()` では `ends_at` が空）なので、`starts_at` が同期時点より前なら過ぎているとみなす。
2. **ICS の `SEQUENCE` は同じUIDに対して下がってはいけない。** 前回フィードが `CANCELLED` で SEQUENCE が 1 以上なら、再抽出後も SEQUENCE はそれ以上（1以上）を保つ。0 に戻すのは不可。
3. **一度 CANCELLED にした過去の予定を、同じUIDで CONFIRMED に復活させない。**
4. **対象を広げすぎない。** 公式の販売開始（`ticket-sec*` など、開始時刻は過ぎていても「開始」の履歴としてJSONに残している行）や、試合のキックオフ、まだ来ていない news-times の予定の挙動は変えない。
5. いまソースに残っている、すでに過ぎた news-times 行（例: 22122 の C大阪戦締切 11/22 23:59、22125 / 22126 の岡山戦締切 11/19 12:00）も、同じ規則で生きた `CONFIRMED` にしてはいけない。これは復活バグの修正に含まれる。未来の予定を消したり版を不用意に上げたりしないこと。

実装の置き場所の目安（最小で足りる経路を選ぶ）:

- `tools/generate-calendar-events.js` の `buildNewsTimes()` / `build()` / `applyVersions()`
- `tools/build-ics-feed.js` の live 判定と `tombstonesFor()` / `specOf()`
- 公開画面が `is_visible` をどう見ているか（`is_visible: false` でJSONに残すなら、ICSの live 集合は **`is_visible` を見ていない** ことに注意。`FEEDS.events.select` は `derived_from` の有無だけ。JSONに残すなら ICS 側でも live に載せないこと）

テストを決定的にするため、同期時点（「今日」）を引数やフィクスチャで固定してよい。既存の `--checked-at` だけでは足りないなら、必要な範囲だけ足す。

---

## 守ること

- **変更は最小。** この仕様に必要な生成・ICS・テスト・文書だけにする。販売スケジュールの取得、ニュース一覧の持ち方、`pick()` の21日/30日/25本は、この不具合の必須修正ではない。
- **文書はコードと同じPRで更新する**（`docs/documentation-policy.md`）。少なくとも次を、いまの実装と一致させる。
  - `docs/supporter-timeline-design.md`（「イベント・配布・物販の取り込み」、`SEQUENCE`、 「墓標の作り」: 再抽出されても過ぎた予定は墓標のまま、版は下がらない）
  - 公開JSONの `is_visible` / `status` の意味が変わるなら `docs/data-schema.md`（および同設計書のスキーマ表）
- **PR は下書き。** `main` から新しいブランチを切る。**#409 のブランチ `automation/ticket-sales-20261122-200843` は使わない、更新しない。**
- **マージしない。デプロイしない。** 本番反映は Kou の明示的なOKが別途必要。
- **シークレットを出さない。** `GITHUB_TOKEN` / `GITHUB_TOKEN_SANGA` や認証情報を、ログ・PR本文・文書に書かない。
- 公式サイトへは、確かめに必要な読み取り以外で書き込まない。負荷をかけない（既存の取得マナーに従う）。回帰テストはネットワーク無しのフィクスチャで完結させる。
- 韓国語の文言を新たに公開しない（今回の対象外）。
- データを捏造しない。フィクスチャは「22070 型」の再現だと明記し、本番CSVを勝手に書き換えない。

---

## 終わったかの確かめ方

1. **回帰テストを追加する。** ネットワーク無しで、次を再現すること。
   - 前回の `public/timeline-events.ics`（または同等のフィクスチャ）に、UID `news-22070-sec19-entry-1200` が `STATUS:CANCELLED`・`SEQUENCE:1` である。
   - 前回の `public/data/calendar-events.json` には、そのUIDが無い（#407 後の main と同じ）。
   - `news-times` に、締切 `2026-11-12T12:00:00+09:00` の行が再抽出されている。
   - 同期時点を **2026-11-23**（JST）として生成する。
   - 結果: 公開JSONには生きた予定として出ない（無い、または `is_visible: false` で `confirmed` ではない）。ICS では同じUIDが `STATUS:CANCELLED` のまま、**SEQUENCE は 1 以上**（0 に戻らない、下がらない）。`CONFIRMED` で復活しない。
   - 対照: まだ過ぎていない news-times の予定は、これまでどおり `CONFIRMED` で出る。
2. **既存テストが通る。** 少なくとも次を実行して合格させる。
   - `npm run check:news`
   - `npm run check:timeline`
   - `npm run check:timeline:public`
   - `npm run check:ics-feed`
   - 変更が静的チェックに触れるなら `npm run check:static`
3. **ローカルで生成（または dry-run）し、22070 が復活しないことを確認する。** 公式サイトへの再クロールは必須ではない。main の JSON/ICS を「前回」、再抽出された 22070 行を含む news-times（#409 のCSVをコピーするか、等価のフィクスチャ）を入力に、同期時点 2026-11-23 で `generate-calendar-events.js` と `build-ics-feed.js --feed events` を走らせる。出力を目視またはテストで確認する。必要なら `node tools/fetch-news-articles.js --dry-run --today 2026-11-23` で、22070 が試合の窓で選ばれること（再抽出の入口）だけを確認してよい。本文の取得はしなくてよい。
4. PR本文に、原因（25本上限で落ちたUIDが、試合の窓に入って再抽出され、JSONに無いために SEQUENCE 0 の CONFIRMED で墓標を上書きしたこと）、仕様、テスト結果、文書の更新箇所を書く。下書きのままにする。

---

## 修正後の同期PRについて

この修正PRをマージしたあとでも、**データ同期のPRは自動ではマージしない。** 次に `ticket-sales-sync.yml` が作る下書き（または #409 を作り直したもの）は、公式の sanga-fc.jp / Jリーグチケットと照らして再監査する。22070 が生きた予定として出ていないこと、他の過ぎた締切が CONFIRMED に戻っていないこと、未来の予定（例: 11/24 浦項戦グッズ 16:00、12/19 岡山戦の未開始の販売）が消えていないことを確認してから、Kou のOKでマージ・デプロイする。

#409 の監査で止めた理由は、この復活だけである。その他の差分（浦和戦の削除、12/19 の「発売前」→「空席あり」、22128 の 16:00 など）は当時の公式と一致していた。ただし再監査時は、その時点の公式ページで改めて確認すること。
