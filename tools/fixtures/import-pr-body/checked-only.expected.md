<!-- pending-since: 2030-07-01T13:00:00.000Z -->
## 概要

- チケット販売スケジュールの自動取り込みです（`.github/workflows/ticket-sales-sync.yml`）。手作業の編集は含みません。
- 内容を確認してからマージしてください。自動ではマージしません。
- 変わったデータ: なし
- 公式の販売スケジュールの確認日: 2030-07-01 → 2030-07-02（`docs/sheets/ticket-sales.checked-on.txt`）
- **確認日だけを進めるPRです。** 販売の中身は変わっていません。公開ページの「販売スケジュールの確認日」と各予定の（…確認）が新しい日付になります。
- **公開JSONを変更するPRです。** 取り込んだCSVから `public/data/calendar-events.json` を作り直しています。公開ページ（`public/timeline.html`）が読むデータです。
- 購読フィード（`public/timeline.ics` と `public/timeline-events.ics`）は変わりません。
- 取得日時・確認日・画面表示（受付中・販売中）だけの違いでは、CSVは書き換えません。公式の販売スケジュールの確認日は、解析に成功した日に別のファイルで進めます。

## 変更内容

取得日時の列は毎回動くため、CSVの差分はそのぶん多く見えます。その列を除いて突き合わせた結果です。

### 公開ファイル

- `public/data/calendar-events.json`

## 確認内容

- 取り込み時に `npm run check:static`（`check:timeline` → `check:timeline:public` を含む）を実行し、合格しています。
- GitHub Actionsが作ったPRではワークフローが起動しないため、このPRにはCIの結果が付きません。

## 注意点

- 本番反映はマージと別に、手動のデプロイで行います。

実行: https://github.com/example/actions/runs/3
