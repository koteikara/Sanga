<!-- pending-since: 2030-07-01T13:00:00.000Z -->
## 概要

- チケット販売スケジュールの自動取り込みです（`.github/workflows/ticket-sales-sync.yml`）。手作業の編集は含みません。
- 中身がデータだけなら、CI（「静的検証」）と安全柵（`guardrail`）が通った時点で自動でマージされます（`docs/deploy-policy.md` の「自動マージの安全柵」）。
- 自動マージの設定がそろっていないときと、安全柵が止めたとき（ラベル `needs-kou-approval`）は自動ではマージされません。Issue かPRのコメントで知らせるので、Kou が内容を確かめてからマージします。
- 変わったデータ: ホーム戦の掲載（Jリーグチケット）、ホーム戦の販売日時（Jリーグチケット）
- **公開JSONは変わりません。** 取り込んだCSVから作り直した `public/data/calendar-events.json` は、いまの内容と同じでした。CSVだけを更新するPRです。
- 購読フィード（`public/timeline.ics` と `public/timeline-events.ics`）は変わりません。
- ホーム戦の販売日時は、公式の販売スケジュールが更新できないため、Jリーグチケットの試合ページから補っています（`docs/sheets/home-sales.current.csv`）。公式と日時が違う段階だけ、こちらで上書きします。日時が公式と同じなら公開JSONは変わりません。
- **公式の販売スケジュールの取得は一時停止しています。** 公式サイト（sanga-fc.jp）が戻るまで、取得も解析もしません。`ticket-sales.current.csv` は前回の値のままです。
- **公式の案内の取り込みは一時停止しています。** 公式サイト（sanga-fc.jp）が戻るまで取得しません。案内のCSVは前回の値のままです。
- 取得日時・確認日・画面表示（受付中・販売中）だけの違いでは、CSVは書き換えません。公式の販売スケジュールの確認日は、解析に成功した日に別のファイルで進めます。

## 変更内容

取得日時の列は毎回動くため、CSVの差分はそのぶん多く見えます。その列を除いて突き合わせた結果です。

### ホーム戦の掲載（Jリーグチケット）（`docs/sheets/home-tickets.current.csv`）

```text
追加: 2030-08-01 / 14:00 / 明治安田Ｊ１リーグ / サンプルFC / サンガスタジアム / 発売前 / https://www.jleague-ticket.jp/sales/perform/2000003/001
```

### ホーム戦の販売日時（Jリーグチケット）（`docs/sheets/home-sales.current.csv`）

```text
追加: 2030-08-01 / 一般販売 / 2030-07-20T12:00:00+09:00 / https://www.jleague-ticket.jp/sales/perform/2000003/001
```

公開ファイル（`public/`）の変更はありません。

## 確認内容

- 取り込み時に `npm run check:static`（`check:timeline` → `check:timeline:public` を含む）を実行し、合格しています。
- このPRでも CI（Static Checks の「静的検証」）と安全柵（commit status `guardrail`）が動き、結果がPRに付きます。
- トークン `SANGA_AUTOMATION_TOKEN` が無く `github-actions[bot]` の名前で作られたPRでは、書き込み権限のある人が承認するまでCIが動きません（`docs/deploy-policy.md` の「自動取り込みの PR と CI」）。

## 注意点

- ホーム戦の販売日時が、Jリーグチケットの試合ページの表示と一致しているか。
- マージすると本番サーバーへ自動で反映されます（`docs/deploy-policy.md` の「自動の本番反映」）。反映後の照合が通ると、`main` のコミットに commit status `本番反映` が success で付きます。

実行: https://github.com/example/actions/runs/1
