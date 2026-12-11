> [!NOTE]
> この文書は 12/1 ブリーラム戦の入場開始を 19:15 JST で入れ直し、記事が取り込みの窓の外でも手で予定を足せるようにした指示書です。#423 でマージ済みです。§5 の「ACL アウェイ戦の時差」は、2026-12-11 時点でも未対応です。acl-md8 の 19:00 が日本時間であることは 2026-11-24 に確認済みです（`docs/source-and-license.md`）。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/supporter-timeline-design.md`（手で直せる余地を残す）
> 移動元: `/workspace/sanga/instructions/acl-md6-gate-1915.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11

# 指示書: 12/1 ブリーラム戦「入場開始」を 19:15 JST で入れ直す（koteikara/Sanga）

作成: 2026-11-30（Asia/Tokyo）、Cubo
承認: Kou「#422マージしてデプロイして正しい 19:15 を入れ直そう」（2026-11-30 09:06 JST）
実装: Claude Code / Codex。Cubo は後で監査する。

**期限が近い。** 試合は 2026-12-01（火）21:15 JST キックオフ、開門は 19:15 JST。PR は 12/1 の朝までに出し、Kou のマージ・手動デプロイが 12/1 19:15 JST より前に終わるようにする。

---

## 0. 守ること

- **マージ・デプロイはしない。** PR は下書きで出す。マージと `deploy-production.yml` は Kou の OK の後に人が行う。
- **コードを変えたら、同じPRでドキュメントも直す**（`docs/supporter-timeline-design.md` の「手で直せる余地を残す」節と「道具」表、必要なら AGENTS.md）。
- **関係ない予定に触らない。** 公開JSONで変わってよいのは `news-22105-acl-md6-flow-1715` の1件だけ（と、それに伴うキャッシュバス）。ほかのイベント・販売・試合データを手で書き換えない。
- `docs/sheets/news-times.current.csv` を手で直して済ませない（理由は §2）。
- `docs/sheets/ticket-sales.2026-08-28.csv` などのスナップショットは書き換えない（AGENTS.md）。
- トークンを表示しない・remote URL に埋めない。

---

## 1. ゴール

1. `public/data/calendar-events.json` に `ブリーラム・ユナイテッド戦 入場開始` が **2026-12-01T19:15:00+09:00** で `status: confirmed`、`is_visible: true`、`source_url: https://www.sanga-fc.jp/news/detail/22105`、`derived_from: news_article_edited`（画面では「記事から（手で確認済み）」）で出る。
2. `public/timeline-events.ics`（2本目のフィード）で、同じ UID `news-22105-acl-md6-flow-1715@sanga-timeline.invalid` が **`STATUS:CONFIRMED`・`DTSTART:20261201T101500Z`・`SEQUENCE:2`**（前回の墓標 SEQUENCE 1 より上）になる。
3. 次の `ticket-sales-sync`（記事22105がニュース一覧1〜5ページに無いまま）でも、この予定が **取り消されず、17:15 にも戻らない**。試合（開門時刻）を過ぎた後の同期で、既存の「過ぎたら出さない → フィードは墓標」の規則どおり墓標になるのは構わない。

公式の根拠（2026-11-30 朝に確認）: https://www.sanga-fc.jp/news/detail/22105（2026/11/13、更新なし）
「2026年12月1日(火)19:15キックオフ(日本時間 21:15)」「開門時間 17:15（キックオフ2時間前）」。17:15 は現地（タイ、UTC+7）時間で、JST では 19:15。`public/data/matches.json` の `acl-md6` も `kickoff_time: "21:15"`（JST）。

---

## 2. リポジトリで分かったこと（Cubo 調査、main = 6495462）

### なぜ 22105 は取り消されたか

1. `tools/fetch-news-list.js` はニュース一覧を **5ページだけ**取る（`DEFAULT_PAGES = 5`）。`tools/parse-news-list.js` が `docs/sheets/news.current.csv` を作り直すので、6ページ目へ落ちた記事は CSV から消える。22105 は 2026-11-30 の同期で6ページ目に落ちた（公式一覧で確認）。
2. `tools/fetch-news-articles.js` の `pick()` は **news.current.csv にある記事だけ**から本文を取る。`tools/parse-news-times.js` はその本文から `docs/sheets/news-times.current.csv` を**全部作り直す**。だから記事が窓から外れると、その記事由来の行は、まだ来ていない予定でも消える。前回の行を持ち越す仕組みは無い。
3. `tools/generate-calendar-events.js` の `buildNewsTimes()` は **news-times.current.csv の行を回して**イベントを作る。行が無いので公開JSONから消える。
4. `tools/build-ics-feed.js` の `tombstonesFor()` が、前回フィードにあって今回いない UID を `STATUS:CANCELLED`・SEQUENCE +1 にする。これが PR #422 の `news-22105-acl-md6-flow-1715`（SEQUENCE 0→1）。

→ 仮説「記事が取り込み窓から外れると、記事に変化が無くても未来の予定が取り消される」は**正しい**。

### なぜ 17:15 JST になっていたか

`tools/parse-news-times.js` の `readGateOpen()` は `開門時間` の次の行の `HH:MM` を読み、`atMatchDate()` で **常に `+09:00` を付ける**。ACL アウェイの現地時刻を JST として扱っている。→ 仮説は**正しい**。行は 2026-11-15 の取り込み（b77f137）からずっと 17:15 JST だった。

### 既にある手直しの仕組みと、その限界

- `docs/sheets/news-times.manual.csv`（見出し `event_id,action,kind,label,starts_at,note`、いまは行なし）。`action` は `drop` か `edit`。`generate:timeline:public` と `check:timeline:public` が `--news-times-manual` で渡している。
- **ただし `edit` は、news-times.current.csv にその `event_id` の行があるときだけ効く**（`buildNewsTimes()` が current の行を回し、`manual.get(record.event_id)` で上書きするだけ）。
- Cubo が手元で試した結果（コミットなし）:
  - A. manual に `news-22105-acl-md6-flow-1715,edit,…,2026-12-01T19:15:00+09:00` を足しただけ → 公開JSONに出ない。フィードは CANCELLED・SEQ1 のまま。**データだけでは直らない。**
  - B. A に加えて current に 22105 の行を手で戻す → JSON に 19:15・`news_article_edited`、フィードは CONFIRMED・SEQ2・`DTSTART:20261201T101500Z`。2回目の生成でも変わらない。**ただし次の同期で current が作り直されて行が消え、また取り消される。** 持続しない。
- 墓標まわり（そのまま使える）:
  - `keepSequenceUp()`: 前回が墓標の UID が戻ると、前回の版 +1（取り消しの取り消し）。前回が生きていて中身が同じなら版を動かさない。→ **SEQUENCE は下がらない**仕組みが既にある。
  - `hasPassed()`: 記事由来の予定は、始まり（終わりがあれば終わり）が同期時点を過ぎたら出さない。墓標の期限は試合日 + `TOMBSTONE_DAYS`（7日）。
  - `tools/check-past-news-times.js` と `tools/fixtures/past-news-times/`: 墓標・版の回帰テストの置き場。

---

## 3. やること（最小の変更）

### 3-1. `news-times.manual.csv` に「記事が窓の外でも出す」行を足せるようにする（コード）

**推奨: `action` に `add` を足す。** 既存の `drop` / `edit` と同じファイル・同じ優先順位で、設計（「間違いを見つけたら1行で消せる／直せる」）の延長になる。

- manual CSV の見出しに **`match_id,source_url,checked_on`** を足す（`add` のときだけ必須。`drop` / `edit` では空でよい）。いまは行が無いので互換の問題は出ない。
  - `event_id` から記事番号と試合IDを分解する案もあるが、試合IDにハイフンがあり（`acl-md6`）分解は壊れやすい（`build-ics-feed.js` の `matchOfUid()` の注意書きと同じ理由）。列で明示する。
- `buildNewsTimes()`:
  - current に同じ `event_id` がある → これまでの `edit` と同じに扱う（manual が勝つ）。`add` 行が current の 17:15 に負けないこと。
  - current に無い → manual の行からイベントを作る。`kind` は `NEWS_TIME_KINDS` にあること、`match_id` は `matches.json` にあること、`starts_at` は `+09:00` 付き ISO であること、`source_url` は `https://www.sanga-fc.jp/news/detail/` で始まることを検証し、外れたら `problems` に出す（生成を止める既存の扱いに合わせる）。
  - 作るイベントは current 由来と同じ形。`derived_from: 'news_article_edited'`、`source_checked_at` は `checked_on`、`title` は `${matchLabel(match)} ${label}`。
  - `hasPassed()` はそのまま効かせる（試合後は出さない → フィードで墓標）。
- 生成の要約ログに「手で足した記事由来 N件」を出す。
- 同期PRの本文（`tools/build-import-pr-body.js`）は変えなくてよい。manual は同期で書き換えないファイルなので、差分に出ない。

### 3-2. データ（1行）

`docs/sheets/news-times.manual.csv` に次を足す。

```csv
event_id,action,kind,label,starts_at,note,match_id,source_url,checked_on
news-22105-acl-md6-flow-1715,add,当日の流れ,入場開始,2026-12-01T19:15:00+09:00,記事22105の開門17:15は現地(UTC+7)。JSTは19:15。窓の外でも出す,acl-md6,https://www.sanga-fc.jp/news/detail/22105,2026-11-30
```

（列の並びは実装に合わせてよい。`note` は全角カンマを使わない、またはクォートする。）

### 3-3. UID は同じものを使う（新しい UID にしない）

**推奨: 同じ UID `news-22105-acl-md6-flow-1715` で時刻を 19:15 に直す。**

- 購読カレンダーでは、前回の CANCELLED・SEQ1 が CONFIRMED・SEQ2・19:15 に置き換わり、**予定は1件**のまま正しい時刻に動く。`keepSequenceUp()` がこの形を想定している。
- 新しい UID（例 `…-flow-1915`）にすると、17:15 の墓標が残ったまま 19:15 が別に増える。取り消し済みの予定を取り消し線付きで残すアプリ（Outlook、Apple カレンダーの一部設定）では2件並び、紛らわしい。さらに、記事が窓に戻ったとき古い UID が 17:15・CONFIRMED で復活しうる（防ぐには drop 行も要る）。
- 同じ UID なら、記事が窓に戻って parser が 17:15 の行を出しても、manual の `add`（= edit 扱い）が勝って 19:15 のまま。**17:15 は戻らない。**
- UID の末尾 `1715` と中身の 19:15 がずれるのは見た目だけ（UID は識別子で、利用者には見えない）。設計ドキュメントにその旨を1行書く。

### 3-4. 回帰テスト

`tools/check-past-news-times.js`（または同じ形の新しい確認）に、`tools/fixtures/past-news-times/` を使って次を足し、`check:static` から回るようにする。

1. 前回フィードで `news-22105-acl-md6-flow-1715` が CANCELLED・SEQ1・`DTSTART:20261201T081500Z`。news-times.current に 22105 の行が**無い**。manual に `add` 行（19:15）。同期時点は 2026-11-30 → JSON に 19:15・confirmed、フィードは CONFIRMED・SEQ2・`DTSTART:20261201T101500Z`。
2. 同じ入力でもう一度作る → 版も中身も変わらない（`--check` が通る）。
3. current に 17:15 の行が**ある**＋manual の `add` → 19:15 が勝つ。重複イベントにならない。
4. 同期時点を 2026-12-02 にする → JSON に出ない。フィードは CANCELLED、版は前回以上（下がらない）。
5. manual の `add` で `match_id` が matches.json に無い／`starts_at` に `+09:00` が無い → 生成が問題として止まる。

---

## 4. 確認の仕方（PR本文に結果を貼る）

```bash
npm ci   # 必要なら
npm run generate:timeline:public
npm run check:static
```

UID の前後比較（main と PR head）:

```bash
for r in origin/main HEAD; do
  echo "== $r"
  git show $r:public/timeline-events.ics | tr -d '\r' \
    | awk 'BEGIN{RS="END:VEVENT"} /UID:news-22105-acl-md6-flow-1715/' \
    | grep -E '^(DTSTART|STATUS|SEQUENCE|LAST-MODIFIED):'
done
# 期待: main = 20261201T081500Z / CANCELLED / 1 → HEAD = 20261201T101500Z / CONFIRMED / 2
```

公開JSON:

```bash
node -e "const d=require('./public/data/calendar-events.json');console.log(d.events.filter(e=>e.id.includes('22105')))"
# 期待: starts_at 2026-12-01T19:15:00+09:00, status confirmed, derived_from news_article_edited
```

窓の外での同期を真似る（22105 が news.current.csv / news-times.current.csv に無い状態で作り直す）:

- 上の 3-4 の 1・2 がそれ。加えて手で: 一時ブランチで news-times.current.csv から 22105 の行が無いことを確かめ、`npm run generate:timeline:public` を2回続けて回し、2回目で差分が出ないこと、19:15 が confirmed のままであること。

**予想される別の差分（触らないで、PR本文に書く）:** 生成を今日やり直すと、`build-ics-feed.js` が試合日+7日を過ぎた sec15（11/21 浦和戦）の墓標6件（22091、22093、22127、22130、22157×2）をフィードから外す。Cubo の試行でも出た。次の同期でも同じことが起きる既存の期限切れで、手で戻さない。DTSTAMP も 22105 の更新時刻へ進む。

---

## 5. 任意・別件（このPRでは必須にしない）: ACL アウェイの時差

- 原因: `readGateOpen()`（と `readAclAwayTicket()` が読む当日の時刻）が、ACL アウェイの記事にある現地時刻にそのまま `+09:00` を付ける（`atMatchDate()`）。
- 影響しうる次の試合: `acl-md8` 2027-02-16 ポートFC（タイ、アウェイ）。matches.json の `kickoff_time: "19:00"` が JST か現地かは**未確認**。同じ形の記事が出れば、開門がまた2時間早く出る。MD4（ハノイ、UTC+7）で同じことが起きたかは未確認（もう過ぎている）。
- 提案（別PR）: 記事本文の「HH:MMキックオフ(日本時間 HH:MM)」から時差を求め、ACL アウェイの記事から読んだ時刻を JST へずらす。「日本時間」の併記が無いときは、ずらさずに警告して行を出さない（誤った時刻を出すより、出さないほうを選ぶ。設計の「出さないほうを厚く決める」と同じ）。試合の `kickoff_time`（JST）との差が整数時間かも確かめる。フィクスチャに 22105 の形を足す。
- 19:15 の入れ直しは manual の行で済むので、この修正を待たなくてよい。

---

## 6. やらないこと

- マージ・Ready 化・デプロイ・ワークフロー起動。
- `fetch-news-list.js` のページ数を増やして解決すること（窓が広がるだけで、いずれまた落ちる。取得量も増える）。
- news-times.current.csv を手で直してコミットすること（次の同期で消える）。
- 新しい UID で 19:15 を足すこと（§3-3）。
- 17:15 の墓標を消す・版を下げること。
- 22105 以外の予定、販売スケジュール、matches.json の変更（`acl-md8` の時刻確認も別件）。
- 既知の残り（players.json 40/39、`news.checked_at` 2026-11-09、DTSTAMP 巻き戻りの `stampOf()` 改善）は別PR。

---

## 7. 決まっていること（Kou、2026-11-30 09:50 JST）

- **`add` の仕組みを入れて恒久化する。** この PR で実装する。今回だけのデータ直し（§2 の B）は採らない。
- 時差の修正（§5）は**この PR ではやらない。** 別件として後で判断する。
- PR は **下書きのまま** 止める。マージ・Ready 化・デプロイは Kou の OK の後。
