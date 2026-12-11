# ドキュメントアーカイブ

## 目的

完了済みの計画、過去のAI作業記録、未導入の調査・連携案を、現行仕様や現在の作業指示と区別して保管します。

## 利用ルール

- 通常の実装前必読文書には含めません。
- 現在の仕様・手順は `AGENTS.md` と `docs/documentation-policy.md` から辿ります。
- 過去の判断理由、検証結果、変更経緯を確認するときだけ参照します。
- アーカイブ内のコマンド、件数、ファイル位置、作業指示を現在も有効と仮定しません。
- アーカイブ文書を現行へ戻す場合は、実装と照合して別PRで更新します。

## 一覧

### AI作業履歴

| 文書 | 対象期間 | 内容 |
| --- | --- | --- |
| `ai/GOAL-2026-06-22_to_2026-07-09.md` | 2026-06-22〜2026-07-09 | 完了済みタスクの目標 |
| `ai/PLAN-2026-06-22_to_2026-07-09.md` | 2026-06-22〜2026-07-09 | 完了済みタスクの計画 |
| `ai/WORKLOG-2026-06-22_to_2026-07-09.md` | 2026-06-22〜2026-07-09 | 作業・検証記録 |

### 実装計画

| 文書 | 状態 |
| --- | --- |
| `implementation/squad-bench-pitch-overlap-plan.md` | PR #146・#151で実装済み。実装経緯と検証結果を保管 |

### 調査

| 文書 | 状態 |
| --- | --- |
| `research/headroom-research.md` | 未導入。再検討時に最新状況を再調査する |
| `research/browser-check-tools.md` | 2026-11-26。ブラウザ画面チェック用ツールの比較。結論は Playwright のまま（構成は変えていない） |
| `research/career-quiz-form-analytics.md` | 2026-12-01。お問い合わせとクイズ計測の方法の比較。Google フォームへのリンク（#434）と Worker＋Analytics Engine（#436）を採用。却下した案（GA4、SaaS、自前フォーム等）の理由 |
| `research/starserver-form.md` | 2026-12-01。スターサーバー側でフォームを作れるかの調査。採用せず。フリープランの制約の記録 |

### GrokBot の指示書・監査メモ（2026-11〜12）

2026-11-23〜12-10 に、作業用ボット GrokBot（文中の名前は Cubo など。運営者は Kou）が書いた指示書・監査メモ・デザインメモです。
2026-12-11 に zip で受け取った58件のうち、現行文書に無い情報（判断の理由、却下した案、未対応の課題、運用の実測）を
含む39件をここに置きました。どれも関係するPRはマージ済み（または中止）で、**現行の作業指示ではありません**。
文中の許可（「この PR だけマージしてよい」など）や禁止は当時のもので、いまは効力がありません。

- 文中の `/workspace/sanga/instructions/…`・`audits/…`・`research/…`・`design/…` は、それぞれ `docs/archive/` の同名のフォルダを指します。入れなかったファイルへの参照は、そのまま残しています。
- 各ファイルの冒頭に、状態・現行の参照先・伏せ字の有無を書きました。本文は、次の伏せ字と、下の省略・リンクの直し・行末の空白1か所（`git diff --check` のため）を除いて書き換えていません。伏せ字にしたもの: 運営者の別サイトのドメインと、同じ Cloudflare アカウントの別 Worker の名前、相手の X アカウントの表示名・数値 ID・自己紹介、学校の公式サイトの URL、非公開の出典メモ（`sources.md`）の中身の要約。
- `instructions/career-sanga-quiz-redesign.md` は、末尾の DESIGN.md の全文（コミット `bca3fba` と同じ）を省きました。`design/career-sanga-design-notes.md` の DESIGN.md へのリンクは、コミット `48a942d` の版を指すように直しました。

#### 指示書（`instructions/`）

| 文書 | 対象 | 状態 |
| --- | --- | --- |
| `career-sanga-quiz.md` | Career Path SANGA（当時の仮称キャリアサンガ）Q1〜Q3 | #432・#433・#438 でマージ。Q4（偏差値の統計）は未着手で、当初の設計がここにある |
| `career-sanga-quiz-redesign.md` | #438 の作り直し（白いカード） | マージ済み。2026-12-06 に置き換わった。iPhone 実機テストの手順を含む |
| `career-quiz-followup-1.md` | 追加修正 1 | #439 でマージ |
| `career-quiz-school-names.md` | 学校名の表記 | #435 でマージ。境界の判断（道立・県立でない学校など） |
| `pre-q3-cleanup.md` | Q3 前の小さな直し | #437 でマージ。非公開 CSV で作り直すと表記が戻る危険の教訓 |
| `contact-and-quiz-events-plan.md` | お問い合わせとクイズ計測の計画 | #434・#436 でマージ |
| `contact-form-worker.md` | 自前フォーム＋Worker＋Turnstile | **中止**（2026-12-01）。実装していない |
| `privacy-draft.md` | `privacy.html` の文面案 | #434・#436 で公開。書かなかったこと（アクセスログ等）の判断 |
| `kou-google-form-setup.md` | お問い合わせの Google フォームの作り方 | 作成済み。設定の要点は `docs/site-index.md`「フォーム側の設定」 |
| `acl-md6-gate-1915.md` | 12/1 ブリーラム戦の入場開始 | #423 でマージ。§5 の ACL アウェイの時差は未対応 |
| `fix-past-deadline-ics-revival.md` | 過ぎた締切の墓標が生き返る不具合 | #412 でマージ |
| `sync-followups-4.md` | #412 の残り4件 | #413 でマージ |
| `supporter-tools-listing.md` | 入口のサポーター仲間のツール | #428 でマージ・本番反映。掲載前の確認項目 |
| `release-pr428.md` | #428 の本番リリース手順 | 2026-12-03 に実施 |

#### 監査メモ（`audits/`）

| 文書 | 対象 |
| --- | --- |
| `q1-json.md`、`pr432.md`、`pr433.md`、`pr435.md`、`pr437.md` | Career Path SANGA のデータと規則（#432〜#437） |
| `pr434.md` | お問い合わせのリンクとプライバシーポリシー（#434） |
| `pr436.md` | クイズ計測の Worker と初回デプロイ（#436） |
| `pr438.md`、`pr438-r2.md` | クイズのページ（#438）とその作り直し |
| `career-quiz-live.md` | 公開中のクイズの点検（2026-12-10） |
| `pr413-414.md`、`pr423.md`、`pr426.md` | タイムラインの生成・手入力・場内の催し（#413・#414・#423・#426） |
| `pr422.md`、`pr425.md`、`pr427.md` | 定期の取り込み。ACL アウェイの時差の発見、定期実行の遅れの実測、パーサが読まない記事の形 |
| `pr416.md` | ホテル候補で今日以前の泊を取り直さない（#416） |
| `pr428.md` | 入口のサポーター仲間のツール（#428） |
| `pr472.md`、`pr474.md`、`pr475-476.md` | 天皇杯・ルヴァン杯の非表示と墓標、チケット解析とホテル取得の修正（#472〜#476） |

#### デザインメモ（`design/`）

| 文書 | 状態 |
| --- | --- |
| `career-sanga-design-notes.md` | 2026-12-05。見た目の方向 A/B/C の比較と、B を選んだ記録。現行の見た目は `docs/design/career-sanga-DESIGN.md` |

#### 入れなかったもの（19件）

| 文書 | 理由 |
| --- | --- |
| `instructions/` の `acl-md8-source-official.md`、`emperors-cup-2026-out.md`、`hotel-keep-past-nights.md`、`levain-tombstone-and-hotels-readme.md`、`news-time-haifu.md`、`ticket-sync-and-hotels-visible.md`、`supporter-tools-listing-thumbs.md`、`contact-google-form-link.md`、`quiz-events-worker.md`、`pr432-fixes.md` | 中身が現行文書（`supporter-timeline-design.md`、`hotels-operation-flow.md`、`site-index.md`、`quiz-events.md`、`workers.md`、`career-quiz.md`、WORKLOG）と重なる。`emperors-cup-2026-out.md` はスナップショットの CSV を正本とする誤った前提を含む |
| `instructions/kou-todo-contact-and-events.md` | 完了済みの TODO。使える情報はほかの文書と重なる |
| `audits/` の `pr418.md`、`pr419.md`、`pr424.md`、`pr429.md`、`pr430.md` | 定期の取り込み・選手追加の確認が中心で、現行文書にない知見が無い |
| `audits/pr428-body-fixed.md` | PR 本文の下書き（実際の PR 本文と重なる） |
| `design/career-sanga-DESIGN.md`、`design/career-sanga-DESIGN.bak-2026-12-05b.md` | 旧版。git 履歴（`bca3fba`、`48a942d`）に同じ版がある。現行は `docs/design/career-sanga-DESIGN.md` |

### 連携案

| 文書 | 状態 |
| --- | --- |
| `integrations/AGMSG_ROLES.md` | 現在のリポジトリ運用では未使用 |
