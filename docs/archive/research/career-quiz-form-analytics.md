> [!NOTE]
> この文書は、お問い合わせの受け方とクイズの計測の方法を比べた調査（2026-12-01）です。Google フォームへのリンク（#434）と Worker＋Analytics Engine（#436）を採りました。却下した案と理由の記録として残します。現行の作業指示ではありません。文中の許可・禁止・手順・「まだ〜していない」といった状態は書いた当時のもので、いまは効力がありません。
> 現行の参照先: `docs/site-index.md`「お問い合わせとプライバシーポリシー」、`docs/quiz-events.md`
> 移動元: `/workspace/sanga/research/career-quiz-form-analytics.md`（GrokBot の作業場所。文中の名前は Cubo など。2026-12-11 に zip で受け取った）
> アーカイブ日: 2026-12-11
> 伏せ字: 運営者がこのサイトとは別に持つドメインの名前を「［伏せ字: 運営者の別サイトのドメイン］」にしました。

# キャリアサンガ（仮）: 問い合わせフォームとクイズ計測の判断材料

作成: 2026-12-01（JST）クーボ（調査のみ。リポジトリ変更・アカウント作成・外部への連絡はしていない）
対象: SANGA TOOLBOX（https://sangasanga.stars.ne.jp/ 、koteikara/Sanga main `faf7117`）に `public/career-quiz.html` を足す前提。
ルール: 価格・上限・機能は 2026-12-01 に開いた公式ページだけを根拠にした。確かめられなかったものは「未確認」。

---

## 0. 前提として確かめたこと（リポジトリ）

| 項目 | 結果 | 根拠 |
| --- | --- | --- |
| ホスティング | 「スターレンタルサーバー」へ GitHub Actions から FTP で `public/` を反映 | `docs/deploy-policy.md` |
| 契約プラン | **リポジトリに記載なし → 未確認**。初期ドメイン `*.stars.ne.jp` はフリープランでも有料プランでも付く形式のため、ドメインからは判別できない。Kou がサーバーパネルで見る必要あり | — |
| `.htaccess` | `public/.htaccess` あり（`.mjs` の MIME 指定のみ） | `public/.htaccess` |
| 本番の応答 | `server: nginx`、静的 HTML を返している（2026-12-01 15:18 JST に HEAD で確認） | curl |
| プライバシーポリシー/問い合わせページ | **無い**。`public/` に privacy / contact 系のファイルは無く、トップの ABOUT に「Cookie を使わないアクセス解析（Cloudflare Web Analytics）を使っています。」の一文だけ | `public/index.html` 174行目 |
| 外部へ送る仕組み | 本番ホストのときだけ `static.cloudflareinsights.com/beacon.min.js` を読み込む（`public/assets/analytics.js`）。ほかの第三者スクリプトは HTML から読んでいない | `public/assets/analytics.js`、`public/*.html` の src/href 集計 |
| 週報の読み方 | Cifra は SANGA TOOLBOX を Cloudflare の requestPath 別ページビューで全ページ集計している | `/workspace/cifra/report-format-notes.md` 21行目 |

### スターレンタルサーバーの仕様（公式）

- フリープラン（現在は「新規受付終了のプラン」の分類）: メールアドレス数「なし」、メールサポートなし、**メール送信数制限の目安 100通/日**、データベース5個、ファイル数上限 30,000、**3ヶ月ごとに契約更新の手続きが必要**。
  出典: https://www.star.ne.jp/support/manual/man_server_freeplan.php
- 有料（ライト 253円～/月、スタンダード 550円～、ビジネス 2,090円～、税込・36ヶ月契約時）: PHP8/PHP7、オリジナルCGI、.htaccess編集、**「メールフォームの設置」（ワンクリック）**、メールアカウント無制限。
  出典: https://www.star.ne.jp/service/functions.php 、https://www.star.ne.jp/price/
- 2024-12-19 のリリースでフリープランも「PHPやMySQLも利用可能」と案内されている。
  出典: https://www.star.ne.jp/news/detail.php?view_id=14011
- フリープランで「メールフォームの設置」機能が使えるか、PHP の `mail()` が外部宛てに届くか: **未確認**（フリープラン仕様ページに記載なし）。
- 旧「スターサーバーフリー」は 2025-03-31 で終了済み（https://www.star.ne.jp/free/ ）。いまの本番がそれでないことはデプロイが動いていることから明らか。

---

## トピック1: 問い合わせフォーム

用途: クイズの削除・訂正依頼と一般の問い合わせ。トップから1つのフォームへ、クイズからもそこへリンク。

### 候補の比較

| 候補 | 手間（PR数／Kou自身の作業） | スパム対策 | 個人情報（メール等）の置き場所・見られる人 | 費用・上限 | 保守 |
| --- | --- | --- | --- | --- | --- |
| **A. Google フォーム（リンクで開く）** サイト運用用 Google アカウント | PR 1本（トップとクイズにリンク＋案内文、下記のプライバシーページ）。Kou: フォーム作成、「新しい回答についてのメール通知」をオン、URL を渡す | Google フォームに CAPTCHA の設定項目は見つからず → **未確認**。必須項目と選択肢で雑な投稿は減らせる | Google（運用用アカウントの Google ドライブ／リンクしたスプレッドシート）。見られるのはアカウント所有者と共同編集者。共同編集者はリンクしたスプレッドシートも見える（公式に注意書きあり） | 無料。2026年9月から「合計保存容量 1 GB、フォームあたりの回答数 50 万件」の上限 | ほぼ無し。CSVで書き出し・削除できる |
| A'. Google フォームを iframe 埋め込み | A と同じ＋埋め込み枠 | 同上 | 同上。ただし**埋め込んだページで Google のスクリプトが読み込まれる**ので外部送信の告知対象が増える | 同上 | 同上 |
| B. 自前フォーム → Cloudflare Worker（workers.dev）＋ Turnstile → メール通知 | PR 2〜3本（Worker のコード置き場を新設、フォームページ、プライバシーページ）。Kou: Worker のデプロイ認証、Turnstile ウィジェット作成（ホスト名 `sangasanga.stars.ne.jp` を登録）、メール送信の設定 | Turnstile 無料（ウィジェット20個まで、チャレンジ無制限、Cloudflare 以外のサイトでも使える）＋サーバー側検証 | メール本文として Kou の受信箱へ。Worker 側で保存しない作りにできる。D1/KV に保存するなら Cloudflare アカウント内 | Workers Free 1日10万リクエスト、CPU 10ms/回。超えると失敗するだけ（Free は課金されない）。**メール送信は Cloudflare DNS 上のドメインが必須**で、Free プランは「認証済みの宛先アドレス」にだけ送れる（無料） | Worker・Turnstile のキー管理、送信元ドメインの維持 |
| C. スターサーバーの PHP（メールフォーム機能／`mail()`） | プラン次第。PHP 1本＋フォーム。Kou: サーバーパネルで設定 | 自作（reCAPTCHA/Turnstile を自分で組む） | サーバー上のメール送信経由で Kou のアドレスへ | フリープランならメールアカウント無し・送信目安 100通/日。外部宛てに届くか**未確認**。有料プランならメールフォーム機能あり（月253円～） | PHP の脆弱性対応がこちらの責任になる。FTP 同期の対象外ファイルが増える |
| D. Formspree | PR 1本。Kou: アカウント作成 | reCAPTCHA、ドメイン制限、基本スパムフィルタ（Free でも可） | Formspree（米国のサービス。保存地域は**未確認**）。Free は受信箱の保存30日 | **Free は「テスト・開発用」と明記**、月50件 | — |
| E. Tally | PR 1本（リンク）。Kou: アカウント作成 | 無料で使える範囲の CAPTCHA 有無は**未確認** | Tally（ベルギーの会社、「フォームデータはすべて欧州に保存」と公式に記載） | 無料で「フォーム数・回答数無制限（fair usage の範囲）」。Tally のロゴ表示は無料版では消せない（Pro $24/月で消せる） | ほぼ無し |

出典:
- Google フォーム: 回答の表示・通知・上限 https://support.google.com/docs/answer/139706?hl=ja 、公開と共有・埋め込み・メールアドレス収集 https://support.google.com/docs/answer/2839588?hl=ja 、保存先 https://support.google.com/docs/answer/2917686?hl=ja
- Turnstile: https://developers.cloudflare.com/turnstile/plans/ 、https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/
- Workers 上限: https://developers.cloudflare.com/workers/platform/limits/ 、料金: https://developers.cloudflare.com/workers/platform/pricing/ 、workers.dev（「個人・趣味のプロジェクト向け」）: https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- Cloudflare Email Service: 概要 https://developers.cloudflare.com/email-service/ 、料金 https://developers.cloudflare.com/email-service/platform/pricing/ 、上限 https://developers.cloudflare.com/email-service/platform/limits/ 、「Cloudflare DNS を使っている必要がある」 https://developers.cloudflare.com/email-service/get-started/send-emails/ 、Workers の send API https://developers.cloudflare.com/email-routing/email-workers/send-email-workers/
- D1（保存する場合）: Free で 1日 読み500万行・書き10万行、5GB https://developers.cloudflare.com/d1/platform/pricing/
- Formspree: https://formspree.io/plans
- Tally: https://tally.so/pricing

### B を選ぶ場合の注意（Cloudflare メール）
- `sangasanga.stars.ne.jp` は Cloudflare DNS に無いので、送信元には使えない。使えるのは Kou の Cloudflare 上のドメイン（［伏せ字: 運営者の別サイトのドメイン］）を送信ドメインとして登録した場合だけ。SANGA の問い合わせが別サイトのドメインから届く形になる。
- Free プランでの送信先は、アカウントで認証した宛先（Kou 自身のアドレス）に限られる。問い合わせた人への自動返信はできない。
- Email Sending は「Beta」表記（https://developers.cloudflare.com/email-service/ ）。

### プライバシーポリシーへの影響（どの案でも）
- 今のサイトにはプライバシーポリシーも問い合わせ先も無い。フォームでメールアドレスを受け取るなら、少なくとも「何を集めるか・何に使うか・どこに保存されるか（Google 等）・削除の頼み方」を書いたページが要る。`public/privacy.html`（仮）を1本足し、トップの ABOUT とクイズからリンクするのが一番軽い。法的にどこまで必須かの判断はしていない（**未確認**）。
- 問い合わせの返信用メールアドレスは「任意」にし、削除・訂正依頼は「対象の選手名・問題」だけで出せるようにすると、集める個人情報が最小になる。

### 推奨（トピック1）
**A. Google フォームを「リンクで開く」形（埋め込まない）**。
- 新しい事業者が増えない（運用用 Google アカウントは既にある）。ただし新しいサービス利用なので Kou の OK は要る。
- 埋め込まないので TOOLBOX のページから Google への送信が増えない。
- コード側は PR 1本（リンク＋`privacy.html`）。Worker やサーバー側コードの保守が増えない。
- スパムが目立ったら、B（Turnstile 付き Worker）へ切り替える余地を残す。
- Kou の作業: 運用用アカウントでフォームを作る（「メールアドレスを収集」はオフ、返信希望者だけ任意欄に書く形）、回答通知をオン、共同編集者を付けない、フォーム URL を渡す。

---

## トピック2: クイズのイベント計測（何問解いたか・シェアボタン）

前提: 「シェアされた」は **シェアボタンが押された回数** しか測れない。実際に X 等へ投稿されたかは、どの方法でも分からない。

### いまの Cloudflare Web Analytics でできること（公式 FAQ）
- **カスタムイベント: 非対応**（"Does Web Analytics support custom events? Not yet"）。
- **クエリ文字列は記録しない**（UTM も非対応）。`?q=10` のような印は使えない。
- SPA は「ルート変更のたびに計測を送る」。ハッシュ（`#`）の変化が数えられるかは書かれておらず**未確認**。
- 7日間は非サンプリング、それ以降は約10%に集約。低トラフィックのサイトは高い割合でサンプリング。データは過去6ヶ月。広告ブロッカーで止められる。
- ビーコンのエンドポイントへの独自送信はサポート外（"We do not support custom integrations directly with the endpoint"）。
出典: https://developers.cloudflare.com/web-analytics/faq/

### 候補の比較

| 候補 | 手間 | プライバシー | 費用 | 注意点 | Cifra がやること |
| --- | --- | --- | --- | --- | --- |
| **0. 何もしない（基準）** | 0（`career-quiz.html` に既存の analytics.js を入れるだけ。ページ追加 PR に含まれる） | 今と同じ（Cookie なし） | 0円 | 分かるのはクイズページの PV・参照元・国だけ | いまの requestPath 集計に `/career-quiz.html` が自動で増える |
| (d) Web Analytics の「仮想ページビュー」 結果画面で `history.pushState` により `/career-quiz/result` 等へ URL を変える | PR 1本（小）。ただし本番でしか計測が動かないので、効くかは本番で確かめるしかない | 今と同じ | 0円 | 公式は SPA のルート変更を数えると言うが、静的ページでの pushState が確実に数えられるかは**未確認**。変えた URL で再読み込みされると 404 になるので、`.htaccess` で戻す工夫か、その URL にも実ファイルが要る。「何問目まで」を細かく取ると PV が水増しされる | requestPath に仮想パスが出るので、今の表に行が増えるだけ。PV 合計との差を注記 |
| **(a) Cloudflare Worker ＋ Workers Analytics Engine**（workers.dev の小さな受け口） | PR 2本（Worker のコード置き場、クイズ側の送信処理）。Kou: Worker のデプロイ認証、Cifra 用に「Account Analytics: Read」権限の API トークン | 送る項目をこちらで決められる（例: 問題数・正解数・シェアボタン押下だけ。IP や UA を保存しない）。Cookie なし | Free で書き込み 1日10万データポイント、読み取りクエリ 1日1万回。**現在は課金自体が始まっていない**と公式に記載。Workers Free 1日10万リクエスト | データ保持は **3ヶ月**。CORS は Worker 側で `Access-Control-Allow-Origin: https://sangasanga.stars.ne.jp` を返す（`sendBeacon` で送れば簡単）。誰でも偽のイベントを送れる（公開エンドポイントの宿命）。上限を超えたら失敗するだけで課金は無い（Kou はカード未登録の Free） | SQL API（`/accounts/{id}/analytics_engine/sql`）へ週1回クエリ。今の Web Analytics 用トークンにこの権限があるかは**未確認** |
| (a') Worker ＋ D1 | (a) とほぼ同じ＋テーブル設計 | 同上 | Free で書き込み1日10万行 | 保持期間を自分で決められる。集計は自前 SQL | D1 へのクエリ（API） |
| (b) GoatCounter（ホスト版） | PR 1本（スクリプト1行＋`goatcounter.count({event:true})`）。Kou: アカウント作成 | 個人を識別する ID を使わない、Cookie なし（公式）。運営はアイルランド。サーバー所在地は**未確認** | 「妥当な公開利用なら無料」。個人サイトや中小事業は可、毎日数百万 PV は不可（寄付制） | 第三者への外部送信が1社増える。規約は2週間前通知で変わりうる | JSON API あり（別のトークン管理が増える） |
| (b) Umami Cloud | PR 1本（`data-umami-event` 属性）。Kou: アカウント作成 | トラッカーは Cookie 不使用（公式 FAQ）。データ所在地は**未確認** | Hobby $0: 月10万イベント、1サイト、保持6ヶ月。**API アクセスは Pro（$20/月）から** | 無料版は API が無いので Cifra が自動で読めない（ダッシュボード目視かエクスポート） | 手作業 or 有料化 |
| (b) Plausible | 同上 | Cookie なし、EU ホスト | 無料プラン無し。Starter $9/月（月1万PV）、30日トライアル | 有料のみ | API あり |
| (b) Pirsch | 同上 | Cookie なし、ホストはドイツ | 無料プラン無し。$6/月（月1万PV、イベント込み）、30日トライアル | 有料のみ | API あり |
| (b) Simple Analytics | 同上 | Cookie なし、EU ホスト | 「趣味サイト向け」Free: 1ユーザー・5サイト・履歴1ヶ月・**バッジ表示必須**。Free でイベントが使えるかは**未確認** | 履歴1ヶ月 | — |
| (b) Fathom | 同上 | Cookie なし、EU データ分離 | $15/月（月10万PV）、7日トライアル。無料プラン無し | 有料のみ | API あり |
| (c) Google Analytics 4 イベント | PR 1本＋同意・告知の整備。Kou: GA4 プロパティ作成 | **ファーストパーティ Cookie を使う**（`_ga` 有効期限2年 等）。GA の規約で「プライバシーポリシーを公開し、Cookie 等の使用と GA の使用を通知する」義務あり | 無料 | Kou の「Cookie を使わない」方針（ABOUT にも明記）と衝突。告知文の書き換えが必要 | GA4 の Data API か画面（別系統） |

出典:
- Analytics Engine 料金 https://developers.cloudflare.com/analytics/analytics-engine/pricing/ 、上限・保持3ヶ月 https://developers.cloudflare.com/analytics/analytics-engine/limits/ 、SQL API https://developers.cloudflare.com/analytics/analytics-engine/sql-api/ 、書き方 https://developers.cloudflare.com/analytics/analytics-engine/get-started/
- GoatCounter https://www.goatcounter.com/ 、イベント https://www.goatcounter.com/help/events 、規約 https://www.goatcounter.com/help/terms 、GDPR https://www.goatcounter.com/help/gdpr
- Umami 料金 https://umami.is/pricing 、イベント https://umami.is/docs/track-events 、FAQ https://umami.is/docs/faq
- Plausible https://plausible.io/#pricing 、Pirsch https://pirsch.io/pricing 、Simple Analytics https://www.simpleanalytics.com/pricing 、Fathom https://usefathom.com/pricing
- GA4 Cookie https://support.google.com/analytics/answer/11397207?hl=ja 、GA 利用規約（プライバシー条項）https://marketingplatform.google.com/about/analytics/terms/jp/ 、イベント https://support.google.com/analytics/answer/9322688?hl=ja
- 商用利用: GoatCounter は「個人サイトや中小事業は可」と明記。Umami／Plausible／Pirsch／Fathom は有料プランが事業用途を想定。Simple Analytics の Free は「趣味サイト向け」で、アフィリエイト収入があるサイトが該当するかは**未確認**。

### 電気通信事業法の外部送信規律（2023-06-16 施行）
総務省のページの要点:
- 対象は「電気通信事業を営む者」。ホームページの運営のうち「ニュースサイト、まとめサイト等各種情報のオンライン提供」は対象、「企業等のホームページ運営・個人ブログ」「自社商品等のオンライン販売」は電気通信事業に当たらず対象外。
- 対象なら、外部送信させる情報の内容・送信先の名称・利用目的を、日本語・平易な表現で、そのページか容易に到達できるページに示す（または同意取得・オプトアウト）。
- 出典: https://www.soumu.go.jp/main_sosiki/joho_tsusin/d_syohi/gaibusoushin_kiritsu.html
- TOOLBOX（個人のファン向け情報ツール、将来アフィリエイト収入あり）が「各種情報のオンライン提供」に当たるかどうか: **未確認**（総務省はフローチャートや参入マニュアルで判断するよう案内している。こちらで法的判断はしていない）。
- どちらにしても、トピック1の `privacy.html` に「Cloudflare（Web Analytics、［採用すれば］Worker）へ何を送り、何に使うか」を書けば、対象だった場合の公表要件も満たしやすい。安い保険として推奨。GA4 を入れる場合はこの告知が実質必須。

### 推奨（トピック2）
- **まず「0. 何もしない」で公開**し、クイズページの PV を1〜2週見る。追加の手間・新しい事業者・告知の変更がゼロ。
- 「何問まで解いたか／シェアボタン」を取ると決めたら **(a) Worker ＋ Analytics Engine**。理由: Kou の既存 Cloudflare アカウント内で完結し新しい事業者が増えない、Cookie なしで送る項目を最小にできる、Free で上限超過しても課金されない、Cifra は SQL API で週1回読むだけ。弱点は保持3ヶ月（週報で数字を残せば問題ない）と、Worker という新しい保守対象が1つ増えること。
- (d) は 0円だが効くか未検証で、URL を細工する副作用があるので非推奨。GA4 は Cookie 方針と衝突するので非推奨。SaaS を使うなら無料で API もある GoatCounter が次点。

---

## Kou が自分でやること（推奨案の場合）
1. スターサーバーの契約プラン（フリー/ライト等）をサーバーパネルで確認（C 案や PHP の可否判断のため。推奨案では必須ではない）。
2. 運用用 Google アカウントで問い合わせ用の Google フォームを作り、回答のメール通知をオン、URL を共有。
3. `privacy.html` に書く内容（連絡先の扱い・保存先・削除の頼み方・アクセス解析）の OK。
4. 計測を増やす場合のみ: Worker のデプロイ（Claude Code/Codex が書いたものを Kou の認証で wrangler デプロイ）、Cifra 用 API トークン（Account Analytics: Read）の発行。

## 未確認のまま残っている点
- 本番の契約プラン（フリーか有料か）。フリープランでの PHP `mail()` の到達性・メールフォーム機能の可否。
- Google フォームのスパム対策（CAPTCHA 設定の有無）。
- Formspree のデータ保存地域、Tally 無料版の CAPTCHA、Umami Cloud のデータ所在地、GoatCounter のサーバー所在地、Simple Analytics Free でのイベント可否と商用（アフィリエイト）サイトの扱い。
- Cloudflare Web Analytics が pushState／ハッシュ変化を静的サイトで確実に数えるか。
- Cifra の既存トークンに Analytics Engine SQL API を読む権限があるか。
- TOOLBOX が外部送信規律の対象になるか、プライバシーポリシーがどこまで法的に必須か。
