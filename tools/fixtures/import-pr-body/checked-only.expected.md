<!-- pending-since: 2030-07-01T13:00:00.000Z -->
## 概要

- チケット販売スケジュールの自動取り込みです（`.github/workflows/ticket-sales-sync.yml`）。手作業の編集は含みません。
- 中身がデータだけなら、CI（「静的検証」）と安全柵（`guardrail`）が通った時点で自動でマージされます（`docs/deploy-policy.md` の「自動マージの安全柵」）。
- 自動マージの設定がそろっていないときと、安全柵が止めたとき（ラベル `needs-kou-approval`）は自動ではマージされません。Issue かPRのコメントで知らせるので、Kou が内容を確かめてからマージします。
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
- このPRでも CI（Static Checks の「静的検証」）と安全柵（commit status `guardrail`）が動き、結果がPRに付きます。
- トークン `SANGA_AUTOMATION_TOKEN` が無く `github-actions[bot]` の名前で作られたPRでは、書き込み権限のある人が承認するまでCIが動きません（`docs/deploy-policy.md` の「自動取り込みの PR と CI」）。

## 注意点

- マージすると本番サーバーへ自動で反映されます（`docs/deploy-policy.md` の「自動の本番反映」）。反映後の照合が通ると、`main` のコミットに commit status `本番反映` が success で付きます。

実行: https://github.com/example/actions/runs/3
